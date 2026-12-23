"""Localized copy for one-time email codes."""

from .locale import UserLocale


class OtpEmailCopy:
    """Subject and body lines for a branded OTP email."""

    @staticmethod
    def subject(locale: str, purpose: str = "email_confirm") -> str:
        if purpose == "family_delete":
            return UserLocale.pick(
                locale,
                en="Confirm deleting your family's data in Tummytime",
                he="אישור מחיקת נתוני המשפחה ב-Tummytime",
            )
        return UserLocale.pick(
            locale,
            en="Verify your email for Tummytime",
            he="אימות כתובת האימייל שלכם ב-Tummytime",
        )

    @staticmethod
    def heading(locale: str, purpose: str = "email_confirm") -> str:
        if purpose == "family_delete":
            return UserLocale.pick(
                locale,
                en="Confirm deleting your family's data",
                he="אישור מחיקת נתוני המשפחה",
            )
        return UserLocale.pick(
            locale,
            en="Verify your email",
            he="אימות כתובת האימייל",
        )

    @staticmethod
    def code_sentence(locale: str, code: str) -> str:
        return UserLocale.pick(
            locale,
            en=f"Your verification code is {code}.",
            he=f"קוד האימות שלכם הוא {code}.",
        )

    @staticmethod
    def intro(locale: str, purpose: str = "email_confirm") -> str:
        if purpose == "family_delete":
            return UserLocale.pick(
                locale,
                en="Enter this verification code in Tummytime to confirm deleting "
                "your family's data.",
                he="הזינו את קוד האימות הזה ב-Tummytime כדי לאשר את מחיקת נתוני המשפחה.",
            )
        return UserLocale.pick(
            locale,
            en="Enter this verification code in Tummytime to verify your email address.",
            he="הזינו את קוד האימות הזה ב-Tummytime כדי לאמת את כתובת האימייל שלכם.",
        )

    @staticmethod
    def expiry(locale: str, minutes: int) -> str:
        if UserLocale.normalize(locale) == "he":
            return f"הקוד יפוג בעוד {minutes} דקות."
        unit = "minute" if minutes == 1 else "minutes"
        return f"This code expires in {minutes} {unit}."

    @staticmethod
    def preheader(locale: str, code: str, minutes: int) -> str:
        return f"{OtpEmailCopy.code_sentence(locale, code)} {OtpEmailCopy.expiry(locale, minutes)}"

    @staticmethod
    def ignore(locale: str) -> str:
        return UserLocale.pick(
            locale,
            en="If you did not ask for this code, you can ignore this email.",
            he="אם לא ביקשתם את הקוד, אפשר להתעלם מההודעה.",
        )
