"""Localized copy for one-time email codes."""

from .locale import UserLocale


class OtpEmailCopy:
    """Subject and body lines for a branded OTP email."""

    @staticmethod
    def subject(locale: str) -> str:
        return UserLocale.pick(
            locale,
            en="Your tummytime code",
            he="הקוד שלכם ל-tummytime",
        )

    @staticmethod
    def intro(locale: str, purpose: str = "email_confirm") -> str:
        if purpose == "family_delete":
            return UserLocale.pick(
                locale,
                en="Use this code to confirm deleting your family's data.",
                he="השתמשו בקוד הזה כדי לאשר את מחיקת נתוני המשפחה.",
            )
        return UserLocale.pick(
            locale,
            en="Use this code to confirm your email.",
            he="השתמשו בקוד הזה כדי לאשר את כתובת האימייל.",
        )

    @staticmethod
    def expiry(locale: str, minutes: int) -> str:
        if UserLocale.normalize(locale) == "he":
            return f"הקוד יפוג בעוד {minutes} דקות."
        unit = "minute" if minutes == 1 else "minutes"
        return f"This code expires in {minutes} {unit}."

    @staticmethod
    def ignore(locale: str) -> str:
        return UserLocale.pick(
            locale,
            en="If you did not ask for this code, you can ignore this email.",
            he="אם לא ביקשתם את הקוד, אפשר להתעלם מההודעה.",
        )
