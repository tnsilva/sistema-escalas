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
