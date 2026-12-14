TIPS = [
    {
        "key": "tummy_time_start",
        "days_from": 0,
        "days_to": 14,
        "title_en": "Start short tummy time",
        "body_en": "A few minutes of supervised tummy time while awake builds neck strength. Stop if baby gets upset and try again later.",
        "title_he": "התחילו זמן בטן קצר",
        "body_he": "כמה דקות של זמן בטן בהשגחה בזמן ערות מחזקות את הצוואר. אם התינוק מתרגז — עצרו ונסו שוב אחר כך.",
    },
    {
        "key": "tummy_time_daily",
        "days_from": 14,
        "days_to": 90,
        "title_en": "Build up tummy time",
        "body_en": "Aim for several short sessions across the day. Get down on the floor face-to-face to make it social and fun.",
        "title_he": "האריכו את זמן הבטן",
        "body_he": "כמה מפגשים קצרים לאורך היום. שבו מולם על הרצפה כדי להפוך את זה לחברתי ומהנה.",
    },
    {
        "key": "talk_and_sing",
        "days_from": 0,
        "days_to": 180,
        "title_en": "Talk and sing often",
        "body_en": "Narrate what you are doing and sing familiar songs. Hearing your voice supports language and bonding.",
        "title_he": "דברו ושירו הרבה",
        "body_he": "ספרו מה אתם עושים ושירו שירים מוכרים. הקול שלכם תומך בשפה ובקשר.",
    },
    {
        "key": "track_diapers",
        "days_from": 0,
        "days_to": 60,
        "title_en": "Watch diaper patterns",
        "body_en": "Wet and dirty diapers are a useful feeding cue in the early weeks. Log them so both parents stay in sync.",
        "title_he": "עקבו אחרי חיתולים",
        "body_he": "חיתולים רטובים ומלוכלכים הם רמז חשוב להאכלה בשבועות הראשונים. תעדו כדי ששני ההורים יהיו מסונכרנים.",
    },
    {
        "key": "skin_to_skin",
        "days_from": 0,
        "days_to": 30,
        "title_en": "Skin-to-skin cuddles",
        "body_en": "Hold baby skin-to-skin when you can. It helps regulate temperature, heart rate, and feeding cues.",
        "title_he": "מגע עור לעור",
        "body_he": "החזיקו את התינוק עור לעור כשאפשר. זה עוזר בוויסות חום, דופק ורמזי האכלה.",
    },
    {
        "key": "floor_play",
        "days_from": 60,
        "days_to": 180,
        "title_en": "Floor play time",
        "body_en": "Give baby safe floor space with interesting objects just out of reach to encourage reaching and rolling.",
        "title_he": "זמן משחק על הרצפה",
        "body_he": "תנו מרחב בטוח על הרצפה עם חפצים מעניינים במרחק קל כדי לעודד הושטת יד והתהפכות.",
    },
    {
        "key": "growth_check",
        "days_from": 0,
        "days_to": 365,
        "title_en": "Record weight and height",
        "body_en": "Periodic measurements help you spot trends. Compare against WHO percentiles in Growth — talk to your clinician about concerns.",
        "title_he": "רשמו משקל וגובה",
        "body_he": "מדידות תקופתיות עוזרות לראות מגמות. השוו לאחוזוני WHO במסך הצמיחה — התייעצו עם איש מקצוע אם משהו מדאיג.",
    },
]

MILESTONE_CATALOG = [
    {
        "key": "smiles",
        "title_en": "Social smile",
        "title_he": "חיוך חברתי",
        "typical_days_from": 30,
        "typical_days_to": 90,
    },
    {
        "key": "holds_head",
        "title_en": "Holds head steady",
        "title_he": "מחזיקה ראש יציב",
        "typical_days_from": 60,
        "typical_days_to": 120,
    },
    {
        "key": "rolls",
        "title_en": "Rolls over",
        "title_he": "מתהפכת",
        "typical_days_from": 90,
        "typical_days_to": 180,
    },
    {
        "key": "sits_supported",
        "title_en": "Sits with support",
        "title_he": "יושבת עם תמיכה",
        "typical_days_from": 120,
        "typical_days_to": 210,
    },
    {
        "key": "babbles",
        "title_en": "Babbles",
        "title_he": "מלמלת",
        "typical_days_from": 120,
        "typical_days_to": 240,
    },
]


def seed_tips(db) -> None:
    from tummytime.models import Tip

    existing = {t.key for t in db.query(Tip).all()}
    for tip in TIPS:
        if tip["key"] in existing:
            continue
        db.add(Tip(**tip))
    db.commit()
