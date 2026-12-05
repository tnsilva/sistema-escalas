from scheduler import solve_schedule


def base_payload():
    return {
        "employees": [
            {
                "id": "sup",
                "name": "Supervisora",
                "role": "SUPERVISORA",
                "canOperateCashier": True,
                "canOpenStore": True,
                "canCloseStore": True,
                "unavailableDays": [],
                "absences": [],
            },
            {
                "id": "sub",
                "name": "Substituta",
                "role": "SUBSTITUTA",
                "canOperateCashier": True,
                "canOpenStore": True,
                "canCloseStore": True,
                "unavailableDays": [],
                "absences": [],
            },
            {
                "id": "caixa",
                "name": "Caixa",
                "role": "CAIXA",
                "canOperateCashier": True,
                "canOpenStore": False,
                "canCloseStore": True,
                "unavailableDays": [],
                "absences": [],
            },
            {
                "id": "aten",
                "name": "Atendente",
                "role": "ATENDENTE",
                "canOperateCashier": False,
                "canOpenStore": True,
                "canCloseStore": True,
                "unavailableDays": [],
                "absences": [],
            },
        ],
        "config": {
            "regimeType": "6x1",
            "consecutiveDaysOff": False,
            "supervisorPairRule": True,
            "minOpeningStaff": 1,
            "minClosingStaff": 1,
            "requireCashierClosing": True,
            "seasonMode": "NORMAL",
            "maxConsecutiveDays": 6,
            "maxNightShiftsPerWeek": 3,
        },
        "settings": {"coverageGranularity": 30},
        "laborParams": [
            {"code": "MAX_CONSECUTIVE_DAYS", "value": "6"},
            {"code": "MAX_NIGHT_SHIFTS_PER_WEEK", "value": "3"},
        ],
        "coverageRequirements": [
            {
                "dayOfWeek": 1,
                "specificDate": None,
                "startTime": "11:00",
                "endTime": "12:00",
                "minStaff": 1,
                "requiredSkills": [],
                "priority": 1,
            }
        ],
        "days": [
            {"date": "2026-12-07", "dayOfWeek": 1},
            {"date": "2026-12-08", "dayOfWeek": 2},
            {"date": "2026-12-09", "dayOfWeek": 3},
            {"date": "2026-12-10", "dayOfWeek": 4},
            {"date": "2026-12-11", "dayOfWeek": 5},
            {"date": "2026-12-12", "dayOfWeek": 6},
            {"date": "2026-12-13", "dayOfWeek": 0},
        ],
    }


def test_solver_returns_success_for_basic_payload():
    payload = base_payload()
    result = solve_schedule(payload)
    assert result["success"] is True
    assert len(result["shifts"]) == 28


def test_solver_detects_impossible_coverage():
    payload = base_payload()
    payload["coverageRequirements"][0]["minStaff"] = 5
    result = solve_schedule(payload)
    assert result["success"] is False
    assert len(result["conflicts"]) > 0


def test_solver_respects_supervisor_pair_rule():
    payload = base_payload()
    result = solve_schedule(payload)
    assert result["success"] is True

    shifts = result["shifts"]
    by_day = {}
    for shift in shifts:
        by_day.setdefault(shift["date"], []).append(shift)

    for day, entries in by_day.items():
        leaders_off = [
            s for s in entries if s["employeeId"] in ("sup", "sub") and s["shiftType"] == "FOLGA"
        ]
        assert len(leaders_off) <= 1, f"Regra violada em {day}"


def test_solver_rejects_insufficient_team_below_4():
    payload = base_payload()
    payload["employees"] = payload["employees"][:3]
    result = solve_schedule(payload)
    assert result["success"] is False
    assert any("pelo menos 4" in c for c in result["conflicts"])


def test_solver_detects_total_unavailability():
    payload = base_payload()
    for emp in payload["employees"]:
        emp["unavailableDays"] = [1]  # Todos indisponiveis na segunda-feira
    result = solve_schedule(payload)
    assert result["success"] is False
    assert len(result["conflicts"]) > 0


def test_solver_applies_custom_shift_templates():
    payload = base_payload()
    payload["shiftTemplates"] = [
        {
            "code": "ABERTURA",
            "dayType": "WEEKDAY",
            "seasonMode": "ALL",
            "startTime": "10:00",
            "endTime": "19:24",
            "breakStart": "13:30",
            "breakEnd": "14:30",
            "active": True,
        },
        {
            "code": "ABERTURA",
            "dayType": "WEEKEND_HOLIDAY",
            "seasonMode": "ALL",
            "startTime": "09:00",
            "endTime": "18:24",
            "breakStart": "13:00",
            "breakEnd": "14:00",
            "active": True,
        },
    ]
    result = solve_schedule(payload)
    assert result["success"] is True

    weekday_openings = [
        s for s in result["shifts"] if s["shiftType"] == "ABERTURA" and s["dayOfWeek"] not in (0, 6)
    ]
    weekend_openings = [
        s for s in result["shifts"] if s["shiftType"] == "ABERTURA" and s["dayOfWeek"] in (0, 6)
    ]
    assert all(s["startTime"] == "10:00" and s["endTime"] == "19:24" for s in weekday_openings)
    assert all(s["startTime"] == "09:00" and s["endTime"] == "18:24" for s in weekend_openings)


def test_solver_handles_14_day_horizon():
    payload = base_payload()
    payload["days"] = [
        {"date": f"2026-12-{7 + i:02d}", "dayOfWeek": (1 + i) % 7}
        for i in range(14)
    ]
    result = solve_schedule(payload)
    assert result["success"] is True
    assert len(result["shifts"]) == 4 * 14


def test_solver_5x2_sunday_plus_one_or_two_weekday_offs():
    payload = base_payload()
    payload["config"]["regimeType"] = "5x2"
    payload["config"]["consecutiveDaysOff"] = False
    payload["config"]["minOpeningStaff"] = 1
    payload["config"]["minClosingStaff"] = 1
    result = solve_schedule(payload)
    assert result["success"] is True

    for emp in payload["employees"]:
        emp_shifts = [s for s in result["shifts"] if s["employeeId"] == emp["id"]]
        sunday_off = sum(1 for s in emp_shifts if s["dayOfWeek"] == 0 and s["shiftType"] == "FOLGA")
        weekday_offs = sum(1 for s in emp_shifts if s["dayOfWeek"] != 0 and s["shiftType"] == "FOLGA")
        assert sunday_off + weekday_offs == 2
        if sunday_off == 1:
            assert weekday_offs == 1
        else:
            assert weekday_offs == 2


def test_solver_staggers_breaks_across_same_shift():
    payload = base_payload()
    payload["config"]["minOpeningStaff"] = 2
    payload["config"]["minClosingStaff"] = 1
    result = solve_schedule(payload)
    assert result["success"] is True

    first_day = payload["days"][0]["date"]
    day_openings = [
        s for s in result["shifts"]
        if s["date"] == first_day and s["shiftType"] == "ABERTURA"
    ]
    assert len(day_openings) >= 2
    breaks = [(s["breakStart"], s["breakEnd"]) for s in day_openings]
    assert len(set(breaks)) == len(breaks)
