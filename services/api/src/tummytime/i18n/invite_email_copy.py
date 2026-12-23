"""Localized copy for family invite and beta-approval emails."""

from .locale import UserLocale


class InviteEmailCopy:
    """Subject, intro, button, and footer lines for an emailed invite."""

    @staticmethod
    def subject(locale: str, *, approved: bool) -> str:
        if approved:
            return UserLocale.pick(
                locale,
                en="Your Tummytime family space is ready",
                he="מרחב המשפחה שלכם ב-Tummytime מוכן",
            )
        return UserLocale.pick(
            locale,
            en="You're invited to join a family on Tummytime",
            he="הוזמנתם להצטרף למשפחה ב-Tummytime",
        )

    @staticmethod
    def greeting(locale: str, name: str | None) -> str:
        he = UserLocale.for_catalog(locale) == "he"
        if not name:
            return "שלום," if he else "Hi there,"
        if he:
            return f"היי {name},"
        return f"Hi {name},"

    @staticmethod
    def intro(locale: str, *, family: str, inviter: str | None, approved: bool) -> str:
        he = UserLocale.for_catalog(locale) == "he"
        if approved:
            if he:
                return f"הבקשה שלכם אושרה! מרחב המשפחה {family} מוכן ומחכה לכם."
            return f"Your request was approved! Your family space {family} is ready for you."
        if inviter:
            if he:
                return f"קיבלתם הזמנה מאת {inviter} להצטרף אל {family} ב-Tummytime."
            return f"{inviter} invited you to join {family} on Tummytime."
        if he:
            return f"קיבלתם הזמנה להצטרף אל {family} ב-Tummytime."
        return f"You're invited to join {family} on Tummytime."

    @staticmethod
    def button(locale: str, *, approved: bool) -> str:
        if approved:
            return UserLocale.pick(locale, en="Set up your account", he="יצירת החשבון")
        return UserLocale.pick(locale, en="Accept invite", he="קבלת ההזמנה")

    @staticmethod
    def expiry(locale: str, days: int) -> str:
        if UserLocale.for_catalog(locale) == "he":
            if days == 1:
                return "הקישור יפוג בעוד יום אחד."
            return f"הקישור יפוג בעוד {days} ימים."
        unit = "day" if days == 1 else "days"
        return f"This link expires in {days} {unit}."

    @staticmethod
    def link_fallback(locale: str) -> str:
        return UserLocale.pick(
            locale,
            en="If the button does not work, open this link:",
            he="אם הכפתור לא עובד, פתחו את הקישור הזה:",
        )

    @staticmethod
    def ignore(locale: str) -> str:
        return UserLocale.pick(
            locale,
            en="If you were not expecting this, you can ignore this email.",
            he="אם לא ציפיתם להודעה הזו, אפשר להתעלם ממנה.",
        )
