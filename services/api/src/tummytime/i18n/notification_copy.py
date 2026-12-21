from .locale import UserLocale

_CARE_KIND_LABELS = {
    "en": {
        "poop": "Poop",
        "pee": "Pee",
        "diaper_dry": "Dry diaper",
        "feed_left": "Left feed",
        "feed_right": "Right feed",
        "feed_bottle": "Bottle feed",
        "solids": "Solids",
        "sleep": "Sleep",
        "wakeup": "Wakeup",
        "tummytime": "Tummy time",
        "bath": "Bath",
        "temperature": "Temperature",
        "medication": "Medication",
        "vaccine": "Vaccine",
    },
    "he": {
        "poop": "קקי",
        "pee": "פיפי",
        "diaper_dry": "חיתול יבש",
        "feed_left": "שד שמאל",
        "feed_right": "שד ימין",
        "feed_bottle": "בקבוק",
        "solids": "מוצקים",
        "sleep": "שינה",
        "wakeup": "התעוררות",
        "tummytime": "זמן בטן",
        "bath": "אמבטיה",
        "temperature": "חום",
        "medication": "תרופה",
        "vaccine": "חיסון",
    },
}

_CARE_ACTIVITY = {
    "en": {
        "logged": "{reporter} logged a {kind}.",
        "updated": "{reporter} updated a {kind}.",
    },
    "he": {
        "logged": "{reporter} רשמו {kind}.",
        "updated": "{reporter} עדכנו {kind}.",
    },
}

_REMINDERS = {
    "en": {
        "feed_title": "Feeding reminder · {name}",
        "feed_body": "Last feed was about {hours} hours ago.",
        "diaper_title": "Diaper reminder · {name}",
        "diaper_body": "Last diaper was about {hours} hours ago.",
        "measure_title": "Measure {name}",
        "measure_body": "Time for a weight/height check (every {days} days).",
        "custom_title": "Reminder",
    },
    "he": {
        "feed_title": "תזכורת האכלה · {name}",
        "feed_body": "ההאכלה האחרונה הייתה לפני כ-{hours} שעות.",
        "diaper_title": "תזכורת חיתול · {name}",
        "diaper_body": "החלפת החיתול האחרונה הייתה לפני כ-{hours} שעות.",
        "measure_title": "מדידה ל{name}",
        "measure_body": "הגיע הזמן לבדיקת משקל/גובה (כל {days} ימים).",
        "custom_title": "תזכורת",
    },
}

_NUDGES = {
    "en": {
        "feed_title": "Feed log gap · {name}",
        "feed_body": "No feed logged in about {hours} hours.",
        "diaper_title": "Diaper log gap · {name}",
        "diaper_body": "No diaper logged in about {hours} hours.",
        "measure_title": "Growth check-in · {name}",
        "measure_body": "No measurement logged in about {days} days.",
    },
    "he": {
        "feed_title": "פער ברישום האכלה · {name}",
        "feed_body": "לא נרשמה האכלה במשך כ-{hours} שעות.",
        "diaper_title": "פער ברישום חיתול · {name}",
        "diaper_body": "לא נרשם חיתול במשך כ-{hours} שעות.",
        "measure_title": "בדיקת גדילה · {name}",
        "measure_body": "לא נרשמה מדידה במשך כ-{days} ימים.",
    },
}


_CELEBRATIONS = {
    "en": {
        "week1": ("One week with {name}", "Congratulations on the first week. Open the recap."),
        "month1": ("One month with {name}", "Congratulations on the first month. Open the recap."),
        "month3": ("Three months with {name}", "Congratulations on three months. Open the recap."),
        "month6": ("Six months with {name}", "Congratulations on six months. Open the recap."),
        "year1": ("{name} is one!", "Congratulations on the first birthday. Open the recap."),
        "year": ("{name} is {years}!", "Congratulations on another birthday. Open the recap."),
    },
    "he": {
        "week1": ("שבוע עם {name}", "מזל טוב על השבוע הראשון. אפשר לפתוח את הסיכום."),
        "month1": ("חודש עם {name}", "מזל טוב על החודש הראשון. אפשר לפתוח את הסיכום."),
        "month3": ("שלושה חודשים עם {name}", "מזל טוב על שלושה חודשים. אפשר לפתוח את הסיכום."),
        "month6": ("חצי שנה עם {name}", "מזל טוב על חצי שנה. אפשר לפתוח את הסיכום."),
        "year1": ("{name} בן/בת שנה!", "מזל טוב ליום ההולדת הראשון. אפשר לפתוח את הסיכום."),
        "year": ("{name} בן/בת {years}!", "מזל טוב ליום ההולדת. אפשר לפתוח את הסיכום."),
    },
}


class NotificationCopy:
    """Localized push / in-app notification titles and bodies."""

    @classmethod
    def care_activity(
        cls,
        *,
        baby_name: str,
        reporter_name: str,
        kind: str,
        action: str,
        locale: str,
    ) -> tuple[str, str]:
        lang = UserLocale.normalize(locale)
        label = cls.care_kind_label(kind, lang)
        title = f"{baby_name} · {label}"
        verb = "updated" if action == "updated" else "logged"
        kind_in_body = label.lower() if lang == "en" else label
        body = _CARE_ACTIVITY[lang][verb].format(reporter=reporter_name, kind=kind_in_body)
        return title, body

    @classmethod
    def care_kind_label(cls, kind: str, locale: str) -> str:
        lang = UserLocale.normalize(locale)
        return _CARE_KIND_LABELS[lang].get(kind, kind)

    @classmethod
    def feed_gap_reminder(cls, *, baby_name: str, hours: float, locale: str) -> tuple[str, str]:
        return cls._pair("feed", baby_name=baby_name, hours=f"{hours:.1f}", locale=locale)

    @classmethod
    def diaper_gap_reminder(cls, *, baby_name: str, hours: float, locale: str) -> tuple[str, str]:
        return cls._pair("diaper", baby_name=baby_name, hours=f"{hours:.1f}", locale=locale)

    @classmethod
    def measurement_reminder(
        cls, *, baby_name: str, cadence_days: int, locale: str
    ) -> tuple[str, str]:
        lang = UserLocale.normalize(locale)
        catalog = _REMINDERS[lang]
        return (
            catalog["measure_title"].format(name=baby_name),
            catalog["measure_body"].format(days=cadence_days),
        )

    @classmethod
    def daily_tip(
        cls,
        *,
        title_en: str,
        body_en: str,
        title_he: str,
        body_he: str,
        locale: str,
    ) -> tuple[str, str]:
        if UserLocale.normalize(locale) == "he":
            return title_he, body_he
        return title_en, body_en

    @classmethod
    def custom_reminder(
        cls, *, title: str | None, body: str | None, locale: str
    ) -> tuple[str, str]:
        lang = UserLocale.normalize(locale)
        fallback = _REMINDERS[lang]["custom_title"]
        return (title or fallback), (body or "")

    @classmethod
    def feed_nudge(cls, *, baby_name: str, hours: float, locale: str) -> tuple[str, str]:
        return cls._nudge_pair("feed", baby_name=baby_name, hours=f"{hours:.1f}", locale=locale)

    @classmethod
    def diaper_nudge(cls, *, baby_name: str, hours: float, locale: str) -> tuple[str, str]:
        return cls._nudge_pair("diaper", baby_name=baby_name, hours=f"{hours:.1f}", locale=locale)

    @classmethod
    def measurement_nudge(cls, *, baby_name: str, days: int, locale: str) -> tuple[str, str]:
        lang = UserLocale.normalize(locale)
        catalog = _NUDGES[lang]
        return (
            catalog["measure_title"].format(name=baby_name),
            catalog["measure_body"].format(days=days),
        )

    @classmethod
    def celebration(cls, *, key: str, baby_name: str, locale: str) -> tuple[str, str]:
        lang = UserLocale.normalize(locale)
        catalog = _CELEBRATIONS[lang]
        if key.startswith("year") and key != "year1":
            years = key.removeprefix("year")
            title, body = catalog["year"]
            return title.format(name=baby_name, years=years), body
        title, body = catalog.get(key, catalog["week1"])
        return title.format(name=baby_name), body

    @classmethod
    def _pair(cls, prefix: str, *, baby_name: str, hours: str, locale: str) -> tuple[str, str]:
        lang = UserLocale.normalize(locale)
        catalog = _REMINDERS[lang]
        return (
            catalog[f"{prefix}_title"].format(name=baby_name),
            catalog[f"{prefix}_body"].format(hours=hours),
        )

    @classmethod
    def _nudge_pair(
        cls, prefix: str, *, baby_name: str, hours: str, locale: str
    ) -> tuple[str, str]:
        lang = UserLocale.normalize(locale)
        catalog = _NUDGES[lang]
        return (
            catalog[f"{prefix}_title"].format(name=baby_name),
            catalog[f"{prefix}_body"].format(hours=hours),
        )
