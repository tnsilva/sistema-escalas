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


def _resolve_day_times(day_of_week, season, shift_templates):
    """Resolve shift times for a given dayOfWeek using store ShiftTemplates, falling back to SHIFT_TIMES."""
    base = dict(SHIFT_TIMES.get(season, SHIFT_TIMES["NORMAL"]))
    if not shift_templates:
        return base

    is_weekend = day_of_week in (0, 6)
    target_day_type = "WEEKEND_HOLIDAY" if is_weekend else "WEEKDAY"

    code_to_idx = {"ABERTURA": 1, "INTERMEDIARIO": 2, "FECHAMENTO": 3}

    for code, idx in code_to_idx.items():
        # Prefer exact match on dayType + seasonMode, then dayType + ALL, then ALL + season, then ALL + ALL
        candidates = [t for t in shift_templates if t.get("code") == code and t.get("active", True)]
        best = None
        best_score = -1
        for tpl in candidates:
            dt = tpl.get("dayType", "ALL")
            sm = tpl.get("seasonMode", "ALL")
            if dt not in ("ALL", target_day_type):
                continue
            if sm not in ("ALL", season):
                continue
            score = (2 if dt == target_day_type else 0) + (1 if sm == season else 0)
            if score > best_score:
                best_score = score
                best = tpl
        if best:
            base[idx] = (
                best["startTime"],
                best["endTime"],
                best.get("breakStart") or base[idx][2],
                best.get("breakEnd") or base[idx][3],
            )
    return base


def solve_schedule(payload):
    employees = payload["employees"]
    config = payload["config"]
    settings = payload.get("settings", {})
    days = payload["days"]
    coverage_requirements = payload.get("coverageRequirements", [])
    labor_params = payload.get("laborParams", [])
    shift_templates = payload.get("shiftTemplates", [])

    legal_map = {p.get("code"): p.get("value") for p in labor_params}

    max_consecutive_days = int(legal_map.get("MAX_CONSECUTIVE_DAYS", config.get("maxConsecutiveDays", 6)))
    if str(legal_map.get("ALLOW_ACCUMULATED_DAYS_OFF", "0")) == "1":
        max_consecutive_days = max(max_consecutive_days, int(float(legal_map.get("MAX_AWAY_CYCLE_DAYS", max_consecutive_days))))
    female_sunday_alternation = str(legal_map.get("FEMALE_SUNDAY_ALTERNATION", "1")) != "0"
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

    work = {}
    for e in range(num_emp):
        work[e] = {}
        for d in range(num_days):
            work[e][d] = {}
            for s in range(4):
                work[e][d][s] = model.NewBoolVar(f"w_{e}_{d}_{s}")
            model.AddExactlyOne(work[e][d][s] for s in range(4))

    # 1. Regime 5x2 (2 folgas) ou 6x1 (1 folga) por janela de 7 dias
    target_days_off = 2 if config.get("regimeType") == "5x2" else 1
    for e in range(num_emp):
        for w_start in range(0, num_days, 7):
            w_end = min(w_start + 7, num_days)
            chunk_len = w_end - w_start
            if chunk_len == 7:
                model.Add(sum(work[e][d][0] for d in range(w_start, w_end)) == target_days_off)
            else:
                proportional_off = max(0, round(target_days_off * chunk_len / 7))
                model.Add(sum(work[e][d][0] for d in range(w_start, w_end)) >= proportional_off)

    # 2. Folgas consecutivas no regime 5x2 (por semana)
    if target_days_off == 2 and config.get("consecutiveDaysOff", True):
        for e in range(num_emp):
            for w_start in range(0, num_days, 7):
                w_end = min(w_start + 7, num_days)
                if w_end - w_start < 7:
                    continue
                adj_pairs = []
                for d in range(w_start, w_end - 1):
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
        for w_start in range(0, num_days, 7):
            w_end = min(w_start + 7, num_days)
            model.Add(sum(work[e][d][3] for d in range(w_start, w_end)) <= max_night_shifts)

    # 9. Cobertura por janelas de 30/60 minutos usando horarios configurados
    season = config.get("seasonMode", "NORMAL")
    day_times_cache = {}
    for d in range(num_days):
        day_date = days[d]["date"]
        day_of_week = days[d]["dayOfWeek"]
        times_map = _resolve_day_times(day_of_week, season, shift_templates)
        day_times_cache[d] = times_map

        shift_windows = {
            1: (_to_minutes(times_map[1][0]), _to_minutes(times_map[1][1])),
            2: (_to_minutes(times_map[2][0]), _to_minutes(times_map[2][1])),
            3: (_to_minutes(times_map[3][0]), _to_minutes(times_map[3][1])),
        }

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

    # 10. Penalidades de equilibrio (aberturas, fechamentos e rodizio de domingos)
    penalties = []
    sunday_indices = [d for d, info in enumerate(days) if info["dayOfWeek"] == 0]

    for e in range(num_emp):
        for w_start in range(0, num_days, 7):
            w_end = min(w_start + 7, num_days)
            excess_close = model.NewIntVar(0, 7, f"ex_close_{e}_{w_start}")
            model.Add(excess_close >= sum(work[e][d][3] for d in range(w_start, w_end)) - 3)
            penalties.append(excess_close * 10)

            excess_open = model.NewIntVar(0, 7, f"ex_open_{e}_{w_start}")
            model.Add(excess_open >= sum(work[e][d][1] for d in range(w_start, w_end)) - 3)
            penalties.append(excess_open * 10)

        # Incentivar rodizio de domingos quando houver 2+ domingos no periodo
        # Para colaboradoras (FEMININO), aplicar CLT Art. 386 / ACT: um domingo sim, outro nao
        for s_idx in range(len(sunday_indices) - 1):
            d1 = sunday_indices[s_idx]
            d2 = sunday_indices[s_idx + 1]
            if emp.get("gender") == "FEMININO" and female_sunday_alternation:
                model.Add(work[e][d1][0] + work[e][d2][0] >= 1)
            else:
                both_worked = model.NewBoolVar(f"sun_both_{e}_{s_idx}")
                model.AddBoolAnd([work[e][d1][0].Not(), work[e][d2][0].Not()]).OnlyEnforceIf(both_worked)
                model.AddBoolOr([work[e][d1][0], work[e][d2][0]]).OnlyEnforceIf(both_worked.Not())
                penalties.append(both_worked * 15)

    model.Minimize(sum(penalties))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 10.0
    solver.parameters.num_search_workers = 4
    status = solver.Solve(model)

    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return {
            "success": False,
            "conflicts": [
                "Nao foi possivel gerar uma escala respeitando simultaneamente todas as restricoes.",
                f"Verifique se ha colaboradores suficientes para abertura ({min_open}) e fechamento ({min_close}) considerando o regime {config.get('regimeType')}, indisponibilidades e ausencias cadastradas.",
                "Sugestao: reduza o minimo de fechamento ou revise as folgas obrigatorias no periodo."
            ]
        }

    def _fmt_min(m):
        return f"{m // 60:02d}:{m % 60:02d}"

    same_shift_counts = {}
    shifts_out = []
    for e, emp in enumerate(employees):
        for d, day_info in enumerate(days):
            chosen_s = 0
            for s in range(4):
                if solver.Value(work[e][d][s]) == 1:
                    chosen_s = s
                    break
            shift_name = SHIFT_NAMES[chosen_s]
            t = day_times_cache[d].get(chosen_s)
            b_start_str = None
            b_end_str = None
            if t:
                k = same_shift_counts.get((d, chosen_s), 0)
                same_shift_counts[(d, chosen_s)] = k + 1
                s_min = _to_minutes(t[0])
                e_min = _to_minutes(t[1])
                base_bs = _to_minutes(t[2])
                base_be = _to_minutes(t[3])
                dur = max(15, base_be - base_bs)
                min_allowed = s_min + 90
                max_allowed_start = e_min - dur - 60
                offsets = [0, dur, -dur, dur * 2, 30, -30, 90, -90, dur * 3]
                valid_slots = []
                for off in offsets:
                    cs = base_bs + off
                    if min_allowed <= cs <= max_allowed_start and cs not in valid_slots:
                        valid_slots.append(cs)
                chosen_bs = valid_slots[k % len(valid_slots)] if valid_slots else base_bs
                b_start_str = _fmt_min(chosen_bs)
                b_end_str = _fmt_min(chosen_bs + dur)
            shifts_out.append({
                "employeeId": emp["id"],
                "date": day_info["date"],
                "dayOfWeek": day_info["dayOfWeek"],
                "shiftType": shift_name,
                "startTime": t[0] if t else None,
                "endTime": t[1] if t else None,
                "breakStart": b_start_str,
                "breakEnd": b_end_str,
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
