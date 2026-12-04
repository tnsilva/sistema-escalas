import sys
import json
from ortools.sat.python import cp_model

# Turnos: 0 = FOLGA, 1 = ABERTURA, 2 = INTERMEDIARIO, 3 = FECHAMENTO
SHIFT_NAMES = {
    0: "FOLGA",
    1: "ABERTURA",
    2: "INTERMEDIARIO",
    3: "FECHAMENTO"
}

SHIFT_TIMES = {
    "NORMAL": {
        1: ("10:30", "19:18", "14:00", "15:00"),
        2: ("13:40", "22:28", "17:30", "18:30"),
        3: ("14:30", "23:18", "18:30", "19:30"),
    },
    "VERAO": {
        1: ("10:30", "19:18", "14:00", "15:00"),
        2: ("14:00", "22:48", "18:00", "19:00"),
        3: ("15:00", "23:48", "19:00", "20:00"),
    },
    "INVERNO": {
        1: ("11:00", "19:48", "14:30", "15:30"),
        2: ("13:00", "21:48", "17:00", "18:00"),
        3: ("13:30", "22:18", "17:30", "18:30"),
    }
}


def _to_minutes(hhmm):
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def _date_in_range(date_str, start_date, end_date):
    return start_date <= date_str <= end_date

def solve_schedule(payload):
    employees = payload["employees"]
    config = payload["config"]
    settings = payload.get("settings", {})
    days = payload["days"]  # Lista de 7 dicts: {date, dayOfWeek}
    coverage_requirements = payload.get("coverageRequirements", [])
    labor_params = payload.get("laborParams", [])

    legal_map = {p.get("code"): p.get("value") for p in labor_params}

    max_consecutive_days = int(legal_map.get("MAX_CONSECUTIVE_DAYS", config.get("maxConsecutiveDays", 6)))
    max_night_shifts = int(legal_map.get("MAX_NIGHT_SHIFTS_PER_WEEK", config.get("maxNightShiftsPerWeek", 3)))
    granularity = int(settings.get("coverageGranularity", 30))
    if granularity not in (30, 60):
        granularity = 30

    num_emp = len(employees)
    num_days = len(days)

    if num_emp < 4:
        return {
            "success": False,
            "conflicts": ["Equipe insuficiente: sao necessarias pelo menos 4 funcionarias ativas para cobrir abertura e fechamento."]
        }

    model = cp_model.CpModel()

    # Variaveis: work[e][d][s] == 1 se funcionaria e faz turno s no dia d
    work = {}
    for e in range(num_emp):
        work[e] = {}
        for d in range(num_days):
            work[e][d] = {}
            for s in range(4):
                work[e][d][s] = model.NewBoolVar(f"w_{e}_{d}_{s}")
            model.AddExactlyOne(work[e][d][s] for s in range(4))

    # 1. Regime 5x2 (2 folgas) ou 6x1 (1 folga)
    target_days_off = 2 if config.get("regimeType") == "5x2" else 1
    for e in range(num_emp):
        model.Add(sum(work[e][d][0] for d in range(num_days)) == target_days_off)

    # 2. Folgas consecutivas no regime 5x2 (se ativado)
    if target_days_off == 2 and config.get("consecutiveDaysOff", True):
        for e in range(num_emp):
            adj_pairs = []
            for d in range(num_days - 1):
                pair = model.NewBoolVar(f"consec_{e}_{d}")
                model.AddBoolAnd([work[e][d][0], work[e][d + 1][0]]).OnlyEnforceIf(pair)
                model.AddBoolOr([work[e][d][0].Not(), work[e][d + 1][0].Not()]).OnlyEnforceIf(pair.Not())
                adj_pairs.append(pair)
            model.Add(sum(adj_pairs) >= 1)

    # 3. Indisponibilidades individuais por dia da semana
    for e, emp in enumerate(employees):
        unavail = set(emp.get("unavailableDays", []))
        for d, day_info in enumerate(days):
            if day_info["dayOfWeek"] in unavail:
                model.Add(work[e][d][0] == 1)

    # 3.1 Ausencias por intervalo de datas
    for e, emp in enumerate(employees):
        absences = emp.get("absences", [])
        for d, day_info in enumerate(days):
            day_date = day_info["date"]
            for abs_item in absences:
                if _date_in_range(day_date, abs_item["startDate"], abs_item["endDate"]):
                    model.Add(work[e][d][0] == 1)
                    break

    # 4. Supervisora e Substituta nao podem folgar no mesmo dia
    sup_idx = [i for i, emp in enumerate(employees) if emp["role"] in ("SUPERVISORA", "SUBSTITUTA")]
    if config.get("supervisorPairRule", True) and len(sup_idx) >= 2:
        for d in range(num_days):
            model.Add(sum(work[i][d][0] for i in sup_idx) <= 1)

    # 5. Cobertura minima de Abertura e Fechamento por dia
    min_open = config.get("minOpeningStaff", 2)
    min_close = config.get("minClosingStaff", 3)
    if config.get("seasonMode") == "INVERNO":
        min_close = max(2, min_close - 1)

    open_capable = [i for i, emp in enumerate(employees) if emp.get("canOpenStore")]
    close_capable = [i for i, emp in enumerate(employees) if emp.get("canCloseStore")]
    cashier_capable = [i for i, emp in enumerate(employees) if emp.get("canOperateCashier")]

    for d in range(num_days):
        day_date = days[d]["date"]
        day_of_week = days[d]["dayOfWeek"]

        dynamic_min_open = min_open
        dynamic_min_close = min_close

        for req in coverage_requirements:
            req_day = req.get("dayOfWeek")
            req_date = req.get("specificDate")
            if req_date and req_date != day_date:
                continue
            if req_day is not None and req_day != day_of_week:
                continue

            req_min = req.get("minStaff", 0)
            req_start = req.get("startTime", "00:00")
            req_end = req.get("endTime", "23:59")
            skills = set(req.get("requiredSkills", []))

            if "ABERTURA" in skills or _to_minutes(req_start) <= 12 * 60:
                dynamic_min_open = max(dynamic_min_open, req_min)

            if "FECHAMENTO" in skills or _to_minutes(req_end) >= 21 * 60:
                dynamic_min_close = max(dynamic_min_close, req_min)

        model.Add(sum(work[e][d][1] for e in range(num_emp)) >= dynamic_min_open)
        if open_capable:
            model.Add(sum(work[e][d][1] for e in open_capable) >= 1)

        model.Add(sum(work[e][d][3] for e in range(num_emp)) >= dynamic_min_close)
        if close_capable:
            model.Add(sum(work[e][d][3] for e in close_capable) >= 1)

        if config.get("requireCashierClosing", True) and cashier_capable:
            model.Add(sum(work[e][d][3] for e in cashier_capable) >= 1)

    # 6. Evitar fechamento seguido de abertura no dia seguinte
    for e in range(num_emp):
        for d in range(num_days - 1):
            model.Add(work[e][d][3] + work[e][d + 1][1] <= 1)

    # 7. Limite de dias consecutivos por colaboradora
    for e in range(num_emp):
        if max_consecutive_days < num_days:
            for start in range(0, num_days - max_consecutive_days):
                window = [work[e][d][0] for d in range(start, start + max_consecutive_days + 1)]
                model.Add(sum(window) >= 1)

    # 8. Limite de fechamentos por semana
    for e in range(num_emp):
        model.Add(sum(work[e][d][3] for d in range(num_days)) <= max_night_shifts)

    # 9. Cobertura por janelas de 30 minutos
    season = config.get("seasonMode", "NORMAL")
    times_map = SHIFT_TIMES.get(season, SHIFT_TIMES["NORMAL"])

    shift_windows = {
        1: (_to_minutes(times_map[1][0]), _to_minutes(times_map[1][1])),
        2: (_to_minutes(times_map[2][0]), _to_minutes(times_map[2][1])),
        3: (_to_minutes(times_map[3][0]), _to_minutes(times_map[3][1])),
    }

    for d in range(num_days):
        day_date = days[d]["date"]
        day_of_week = days[d]["dayOfWeek"]

        for req in coverage_requirements:
            req_day = req.get("dayOfWeek")
            req_date = req.get("specificDate")
            if req_date and req_date != day_date:
                continue
            if req_day is not None and req_day != day_of_week:
                continue

            req_min = req.get("minStaff", 0)
            req_start = _to_minutes(req.get("startTime", "00:00"))
            req_end = _to_minutes(req.get("endTime", "23:59"))

            for slot_start in range(req_start, req_end, granularity):
                slot_end = min(slot_start + granularity, req_end)
                covered = []
                for e in range(num_emp):
                    for shift_type in (1, 2, 3):
                        shift_start, shift_end = shift_windows[shift_type]
                        if shift_start <= slot_start and shift_end >= slot_end:
                            covered.append(work[e][d][shift_type])
                model.Add(sum(covered) >= req_min)

    penalties = []
    for e in range(num_emp):
        excess_close = model.NewIntVar(0, 7, f"ex_close_{e}")
        model.Add(excess_close >= sum(work[e][d][3] for d in range(num_days)) - 3)
        penalties.append(excess_close * 10)

        excess_open = model.NewIntVar(0, 7, f"ex_open_{e}")
        model.Add(excess_open >= sum(work[e][d][1] for d in range(num_days)) - 3)
        penalties.append(excess_open * 10)

    model.Minimize(sum(penalties))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 10.0
    status = solver.Solve(model)

    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return {
            "success": False,
            "conflicts": [
                "Nao foi possivel gerar uma escala respeitando simultaneamente todas as restricoes.",
                f"Verifique se ha funcionarias suficientes para abertura ({min_open}) e fechamento ({min_close}) considerando o regime {config.get('regimeType')}, indisponibilidades e ausencias cadastradas.",
                "Sugestao: reduza o minimo de fechamento de 3 para 2 ou desative temporariamente as folgas consecutivas."
            ]
        }

    shifts_out = []
    for e, emp in enumerate(employees):
        for d, day_info in enumerate(days):
            chosen_s = 0
            for s in range(4):
                if solver.Value(work[e][d][s]) == 1:
                    chosen_s = s
                    break
            shift_name = SHIFT_NAMES[chosen_s]
            t = times_map.get(chosen_s)
            shifts_out.append({
                "employeeId": emp["id"],
                "date": day_info["date"],
                "dayOfWeek": day_info["dayOfWeek"],
                "shiftType": shift_name,
                "startTime": t[0] if t else None,
                "endTime": t[1] if t else None,
                "breakStart": t[2] if t else None,
                "breakEnd": t[3] if t else None,
            })

    return {
        "success": True,
        "shifts": shifts_out,
        "conflicts": []
    }

if __name__ == "__main__":
    raw = sys.stdin.read()
    data = json.loads(raw)
    result = solve_schedule(data)
    print(json.dumps(result))
