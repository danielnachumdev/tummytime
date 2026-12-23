"""Localized copy for closed-beta review: default family names and rejection email."""

from .locale import UserLocale


class BetaAccessCopy:
    """Family-name default and the polite rejection / waitlist email."""

    @staticmethod
    def default_family_name(locale: str, name: str) -> str:
        if UserLocale.for_catalog(locale) == "he":
            return f"המשפחה של {name}"
        return f"{name}'s family"

    @staticmethod
    def rejection_subject(locale: str) -> str:
        return UserLocale.pick(
            locale,
            en="Thanks for your interest in Tummytime",
            he="תודה על ההתעניינות ב-Tummytime",
        )

    @staticmethod
    def rejection_body(locale: str) -> str:
        return UserLocale.pick(
            locale,
            en="Thanks for your interest in Tummytime! We're not taking any more testers at "
            "this time.",
            he="תודה על ההתעניינות ב-Tummytime! כרגע איננו מקבלים בודקים נוספים.",
        )

    @staticmethod
    def waitlist_offer(locale: str) -> str:
        return UserLocale.pick(
            locale,
            en="Want to hear when spots open? Tap below and we'll keep your request on our "
            "waitlist.",
            he="רוצים לדעת כשיתפנו מקומות? לחצו למטה ונשמור את הבקשה שלכם ברשימת ההמתנה.",
        )

    @staticmethod
    def waitlist_button(locale: str) -> str:
        return UserLocale.pick(
            locale,
            en="Notify me when spots open",
            he="עדכנו אותי כשיתפנו מקומות",
        )

    @staticmethod
    def no_action(locale: str) -> str:
        return UserLocale.pick(
            locale,
            en="If you'd rather not hear from us, there's nothing else to do.",
            he="אם אינכם מעוניינים, אין צורך לעשות דבר.",
        )
