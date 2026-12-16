"""Age-aligned daily routine (סדר יום) catalog.

Content is adapted from public guidance (CDC Learn the Signs / Positive Parenting,
AAP HealthyChildren & infant activity, WHO 24-hour movement / nurturing care).
Tone is supportive; items are optional ideas, not medical advice or scoring.
"""

from __future__ import annotations

# Media: only public, reputable org pages (or omit). Types: image | link | video.
ROUTINE_ITEMS: list[dict] = [
    # --- 0–3 months (0–89 days); some continue later ---
    {
        "key": "tummy_time_supervised",
        "days_from": 0,
        "days_to": 179,
        "sort": 10,
        "category": "motor",
        "title_en": "Supervised tummy time",
        "body_en": "While baby is awake, place them on their tummy with toys at eye level. Short sessions add up — WHO suggests aiming toward about 30 minutes total across the day for non-mobile infants. Stay with them; if sleepy, put them on their back to sleep.",
        "title_he": "זמן בטן בהשגחה",
        "body_he": "כשהתינוק ער, הניחו אותו על הבטן עם צעצועים בגובה העיניים. מפגשים קצרים מצטברים — ארגון הבריאות העולמי ממליץ לשאוף לכ־30 דקות בסך הכול לאורך היום לתינוקות שאינם ניידים. הישארו לידם; אם הם נרדמים, הניחו אותם על הגב לשינה.",
        "media": [
            {
                "type": "link",
                "url": "https://www.cdc.gov/act-early/milestones/2-months.html",
                "label_en": "CDC: tips around 2 months",
                "label_he": "CDC: טיפים סביב גיל חודשיים",
            },
            {
                "type": "link",
                "url": "https://www.aap.org/en/patient-care/healthy-active-living-for-families/infant-physical-activity/",
                "label_en": "AAP: infant physical activity",
                "label_he": "AAP: פעילות גופנית לתינוקות",
            },
        ],
    },
    {
        "key": "talk_sing_respond",
        "days_from": 0,
        "days_to": 729,
        "sort": 20,
        "category": "language",
        "title_en": "Talk, sing, and respond",
        "body_en": "Narrate what you are doing and answer coos or babbles with warmth. Back-and-forth “serve and return” helps language and bonding — you will not spoil a baby by responding.",
        "title_he": "דברו, שירו והגיבו",
        "body_he": "ספרו מה אתם עושים והגיבו לחיוכים ולמלמולים בחום. שיחה הלוך־ושוב תומכת בשפה ובקשר — תגובה לא מקלקלת תינוק.",
        "media": [
            {
                "type": "link",
                "url": "https://www.cdc.gov/child-development/positive-parenting-tips/infants.html",
                "label_en": "CDC: positive parenting for infants",
                "label_he": "CDC: הורות חיובית לתינוקות",
            },
        ],
    },
    {
        "key": "cuddle_hold",
        "days_from": 0,
        "days_to": 179,
        "sort": 30,
        "category": "social",
        "title_en": "Cuddle and hold",
        "body_en": "Spend calm time holding and cuddling. Feeling safe and cared for supports social–emotional development.",
        "title_he": "חיבוק והחזקה",
        "body_he": "הקדישו זמן רגוע להחזקה ולחיבוק. תחושת ביטחון וטיפול תומכת בהתפתחות רגשית־חברתית.",
        "media": [],
    },
    {
        "key": "share_books",
        "days_from": 0,
        "days_to": 1095,
        "sort": 40,
        "category": "language",
        "title_en": "Share a book together",
        "body_en": "A few quiet minutes with a book is enough — point to pictures, use voices, and follow baby’s cues. AAP recommends reading from birth; stop when they look away or fuss.",
        "title_he": "שתפו ספר יחד",
        "body_he": "כמה דקות שקטות עם ספר מספיקות — הצביעו על תמונות, השתמשו בקולות ולכו אחרי הרמזים של התינוק. האקדמיה האמריקאית לרפואת ילדים ממליצה לקרוא מהלידה; עצרו כשמסיטים מבט או מתרגזים.",
        "media": [
            {
                "type": "link",
                "url": "https://www.healthychildren.org/English/ages-stages/baby/Pages/How-to-Share-Books-With-Your-Baby.aspx",
                "label_en": "HealthyChildren: sharing books",
                "label_he": "HealthyChildren: שיתוף ספרים",
            },
        ],
    },
    {
        "key": "floor_free_move",
        "days_from": 0,
        "days_to": 179,
        "sort": 50,
        "category": "motor",
        "title_en": "Floor time to move freely",
        "body_en": "Give safe floor space to kick, reach, and explore. Try not to keep baby in swings, strollers, or seats for long stretches while awake.",
        "title_he": "זמן רצפה לתנועה חופשית",
        "body_he": "תנו מרחב בטוח על הרצפה לבעיטות, הושטת יד וחקירה. השתדלו לא להשאיר את התינוק זמן רב בנדנדות, עגלות או כיסאות בזמן ערות.",
        "media": [
            {
                "type": "link",
                "url": "https://www.who.int/news/item/24-04-2019-to-grow-up-healthy-children-need-to-sit-less-and-play-more",
                "label_en": "WHO: sit less, play more",
                "label_he": "WHO: פחות ישיבה, יותר משחק",
            },
        ],
    },
    {
        "key": "track_bright_toy",
        "days_from": 14,
        "days_to": 119,
        "sort": 60,
        "category": "sensory",
        "title_en": "Follow a bright toy",
        "body_en": "On their back, slowly move a colorful toy left–right and up–down so they can watch it. Keep sessions playful and short.",
        "title_he": "עקבו אחרי צעצוע צבעוני",
        "body_he": "על הגב, הזיזו לאט צעצוע צבעוני ימינה־שמאלה ולמעלה־למטה כדי שיוכלו לעקוב. שמרו על מפגש קצר ומשחקי.",
        "media": [
            {
                "type": "link",
                "url": "https://www.cdc.gov/act-early/milestones/4-months.html",
                "label_en": "CDC: ideas around 4 months",
                "label_he": "CDC: רעיונות סביב 4 חודשים",
            },
        ],
    },
    {
        "key": "safe_mouth_explore",
        "days_from": 60,
        "days_to": 209,
        "sort": 70,
        "category": "sensory",
        "title_en": "Safe mouth exploration",
        "body_en": "Offer safe toys that are easy to hold — babies learn by mouthing. Avoid sharp, hot, or choke-size objects.",
        "title_he": "חקירה בטוחה בפה",
        "body_he": "הציעו צעצועים בטוחים וקלים לאחיזה — תינוקות לומדים דרך הפה. הימנעו מחפצים חדים, חמים או קטנים מדי לבליעה.",
        "media": [],
    },
    # --- 3–6 months emphasis ---
    {
        "key": "copy_sounds_smiles",
        "days_from": 90,
        "days_to": 209,
        "sort": 80,
        "category": "social",
        "title_en": "Copy sounds and smiles",
        "body_en": "When baby smiles or coos, smile and copy back. Turn-taking play builds social connection.",
        "title_he": "העתיקו קולות וחיוכים",
        "body_he": "כשהתינוק מחייך או ממלמל, חייכו והעתיקו בחזרה. משחק בתורות מחזק קשר חברתי.",
        "media": [
            {
                "type": "link",
                "url": "https://www.healthychildren.org/English/family-life/power-of-play/Pages/the-power-of-play-how-fun-and-games-help-children-thrive.aspx",
                "label_en": "AAP: power of play",
                "label_he": "AAP: כוח המשחק",
            },
        ],
    },
    {
        "key": "reach_roll_toys",
        "days_from": 90,
        "days_to": 209,
        "sort": 90,
        "category": "motor",
        "title_en": "Toys just out of reach",
        "body_en": "On tummy or back, place toys a little out of reach to encourage reaching and rolling. Celebrate effort, then comfort if they tire.",
        "title_he": "צעצועים קצת מחוץ להישג יד",
        "body_he": "על הבטן או הגב, הניחו צעצועים קצת רחוק כדי לעודד הושטה והתהפכות. חגגו מאמץ, ונחמו אם הם מתעייפים.",
        "media": [],
    },
    {
        "key": "lap_bounce",
        "days_from": 90,
        "days_to": 179,
        "sort": 100,
        "category": "motor",
        "title_en": "Gentle lap bounce",
        "body_en": "Hold baby securely under the arms with feet on your lap and let them bounce. Sing or talk while you move together.",
        "title_he": "קפיצות עדינות על הברכיים",
        "body_he": "החזיקו בבטחה מתחת לבתי השחי עם הרגליים על הברכיים ותנו לקפוץ קלות. שירו או דברו תוך כדי תנועה משותפת.",
        "media": [],
    },
    # --- 6–9 / 9–12 months ---
    {
        "key": "peekaboo",
        "days_from": 150,
        "days_to": 364,
        "sort": 110,
        "category": "social",
        "title_en": "Play peek-a-boo",
        "body_en": "Cover your face or a toy briefly, then reveal with a smile. This playful game supports attention and object permanence.",
        "title_he": "שחקו מחבואים (פיקה־בו)",
        "body_he": "כסו לרגע את הפנים או צעצוע, ואז גלו בחיוך. משחק פשוט שתומך בקשב ובהבנה שדברים ממשיכים להתקיים גם כשלא רואים אותם.",
        "media": [
            {
                "type": "link",
                "url": "https://www.cdc.gov/act-early/milestones/9-months.html",
                "label_en": "CDC: ideas around 9 months",
                "label_he": "CDC: רעיונות סביב 9 חודשים",
            },
        ],
    },
    {
        "key": "crawl_explore_safe",
        "days_from": 180,
        "days_to": 364,
        "sort": 120,
        "category": "motor",
        "title_en": "Safe crawl and explore time",
        "body_en": "Clear a safe area and put interesting toys a little away so baby can scoot, roll, or crawl to them. Cheer when they reach a goal.",
        "title_he": "זמן זחילה וחקירה בטוחה",
        "body_he": "פנו מרחב בטוח והניחו צעצועים מעניינים קצת רחוק כדי שיוכלו לזחול או להתגלגל אליהם. עודדו כשמגיעים ליעד.",
        "media": [],
    },
    {
        "key": "dump_fill_blocks",
        "days_from": 180,
        "days_to": 547,
        "sort": 130,
        "category": "motor",
        "title_en": "Dump and fill together",
        "body_en": "Dump blocks or safe objects from a container and put them back in together. Simple cause-and-effect play builds coordination.",
        "title_he": "רוקנו ומלאו יחד",
        "body_he": "רוקנו קוביות או חפצים בטוחים ממיכל והחזירו אותם יחד. משחק סיבה־תוצאה פשוט בונה תיאום.",
        "media": [],
    },
    {
        "key": "wave_bye_signs",
        "days_from": 210,
        "days_to": 364,
        "sort": 140,
        "category": "language",
        "title_en": "Wave bye-bye and simple signs",
        "body_en": "Wave and say “bye-bye” when leaving. You can also model simple gestures so baby can show wants before words.",
        "title_he": "נופפו להתראות וסימנים פשוטים",
        "body_he": "נופפו ואמרו „ביי־ביי” כשיוצאים. אפשר גם להדגים מחוות פשוטות כדי לעזור לבטא רצונות לפני מילים.",
        "media": [],
    },
    {
        "key": "name_point_walk",
        "days_from": 180,
        "days_to": 729,
        "sort": 150,
        "category": "language",
        "title_en": "Name what you see",
        "body_en": "On a walk or around the home, point to cars, trees, animals, or everyday objects and name them. Follow what catches their eye.",
        "title_he": "תנו שם למה שרואים",
        "body_he": "בטיול או בבית, הצביעו על מכוניות, עצים, חיות או חפצים יומיומיים ותנו להם שם. לכו אחרי מה שמושך את תשומת הלב.",
        "media": [],
    },
    {
        "key": "pass_toy_turns",
        "days_from": 210,
        "days_to": 547,
        "sort": 160,
        "category": "social",
        "title_en": "My turn, your turn",
        "body_en": "Pass a toy back and forth. Short turn-taking games practice social rhythm without pressure.",
        "title_he": "התור שלי, התור שלך",
        "body_he": "העבירו צעצוע הלוך־ושוב. משחקי תורות קצרים מתרגלים קצב חברתי בלי לחץ.",
        "media": [],
    },
    {
        "key": "mirror_faces",
        "days_from": 210,
        "days_to": 364,
        "sort": 170,
        "category": "sensory",
        "title_en": "Mirror faces",
        "body_en": "Look in a mirror together and make faces. Point to baby’s reflection and yours while you talk.",
        "title_he": "פנים במראה",
        "body_he": "הסתכלו יחד במראה ועשו פרצופים. הצביעו על ההשתקפות שלהם ושלכם תוך כדי דיבור.",
        "media": [],
    },
    # --- 12–18 / 18–24 / 24+ months ---
    {
        "key": "active_play_outdoors",
        "days_from": 365,
        "days_to": 1095,
        "sort": 180,
        "category": "motor",
        "title_en": "Active play outdoors",
        "body_en": "Walk, climb on safe playground gear, dance, or play with bubbles. Toddlers benefit from lots of varied movement across the day.",
        "title_he": "משחק פעיל בחוץ",
        "body_he": "הליכה, טיפוס בטוח בגינה, ריקוד או בועות סבון. פעוטות נהנים מתנועה מגוונת לאורך היום.",
        "media": [
            {
                "type": "link",
                "url": "https://www.cdc.gov/child-development/positive-parenting-tips/toddlers-1-2-years.html",
                "label_en": "CDC: positive parenting 1–2 years",
                "label_he": "CDC: הורות חיובית לגיל שנה–שנתיים",
            },
        ],
    },
    {
        "key": "special_playtime",
        "days_from": 365,
        "days_to": 1095,
        "sort": 190,
        "category": "social",
        "title_en": "Child-led special playtime",
        "body_en": "Spend 5–10 minutes letting your child lead with blocks, crayons, or simple toys. Praise specifically, imitate, and describe what they do.",
        "title_he": "זמן משחק בהובלת הילד",
        "body_he": "הקדישו 5–10 דקות שבהן הילד מוביל עם קוביות, צבעים או צעצועים פשוטים. שבחו באופן ספציפי, העתיקו ותארו מה הם עושים.",
        "media": [
            {
                "type": "link",
                "url": "https://www.cdc.gov/parenting-toddlers/communication/special-playtime.html",
                "label_en": "CDC: special playtime tips",
                "label_he": "CDC: טיפים לזמן משחק מיוחד",
            },
        ],
    },
    {
        "key": "blocks_pretend",
        "days_from": 365,
        "days_to": 1095,
        "sort": 200,
        "category": "motor",
        "title_en": "Blocks and pretend play",
        "body_en": "Stack blocks, knock them down, or pretend with cups and everyday objects. Simple props spark creativity better than busy electronics.",
        "title_he": "קוביות ומשחק דמיון",
        "body_he": "ערמו קוביות, הפילו אותן, או שחקו בדמיון עם כוסות וחפצים יומיומיים. אביזרים פשוטים מעוררים יצירתיות יותר מאלקטרוניקה עמוסה.",
        "media": [],
    },
    {
        "key": "name_body_parts_song",
        "days_from": 365,
        "days_to": 1095,
        "sort": 210,
        "category": "language",
        "title_en": "Name body parts and sing",
        "body_en": "Ask them to find objects or body parts, or sing songs like “Head, Shoulders, Knees, and Toes.” Expand on words they start (“baba” → “Yes, bottle”).",
        "title_he": "שמות לחלקי גוף ושירה",
        "body_he": "בקשו למצוא חפצים או חלקי גוף, או שירו שירים כמו „ראש, כתפיים, ברכיים וכפות רגליים”. הרחיבו מילים שהם מתחילים („בבק” → „כן, בקבוק”).",
        "media": [
            {
                "type": "link",
                "url": "https://www.cdc.gov/act-early/milestones/2-years.html",
                "label_en": "CDC: ideas around 2 years",
                "label_he": "CDC: רעיונות סביב גיל שנתיים",
            },
        ],
    },
    {
        "key": "ball_kick_roll",
        "days_from": 548,
        "days_to": 1095,
        "sort": 220,
        "category": "motor",
        "title_en": "Roll, kick, and throw a ball",
        "body_en": "Give a soft ball to roll, kick, and throw outdoors or in a clear indoor space. Keep it playful, not competitive.",
        "title_he": "גלגלו, בעטו וזרקו כדור",
        "body_he": "תנו כדור רך לגלגול, בעיטה וזריקה בחוץ או במרחב פנוי בבית. שמרו על משחק, לא תחרות.",
        "media": [],
    },
    {
        "key": "matching_puzzles",
        "days_from": 548,
        "days_to": 1095,
        "sort": 230,
        "category": "sensory",
        "title_en": "Matching and simple puzzles",
        "body_en": "Try shape sorters or simple puzzles. Name each piece as they place it — curiosity matters more than finishing fast.",
        "title_he": "התאמות ופאזלים פשוטים",
        "body_he": "נסו ממייני צורות או פאזלים פשוטים. תנו שם לכל חלק כשמניחים אותו — סקרנות חשובה יותר מסיום מהיר.",
        "media": [],
    },
    {
        "key": "help_simple_chores",
        "days_from": 548,
        "days_to": 1095,
        "sort": 240,
        "category": "care",
        "title_en": "Help with a simple chore",
        "body_en": "Let them carry a napkin to the table or put toys in a basket. Thank them for helping — wanted behaviors thrive on warm attention.",
        "title_he": "עזרה במשימה פשוטה",
        "body_he": "תנו לשאת מפית לשולחן או לשים צעצועים בסל. הודו על העזרה — התנהגויות רצויות פורחות מתשומת לב חמה.",
        "media": [],
    },
    {
        "key": "sand_water_containers",
        "days_from": 548,
        "days_to": 1095,
        "sort": 250,
        "category": "sensory",
        "title_en": "Sand, water, or containers",
        "body_en": "Supervised play with sand toys, tub cups, or spoons and funnels. Sensory exploration supports learning through touch.",
        "title_he": "חול, מים או מיכלים",
        "body_he": "משחק בהשגחה עם כלי חול, כוסות באמבטיה או כפיות ומשפך. חקירה חושית תומכת בלמידה דרך מגע.",
        "media": [],
    },
    {
        "key": "dress_up_pretend",
        "days_from": 730,
        "days_to": 1095,
        "sort": 260,
        "category": "social",
        "title_en": "Dress-up and pretend",
        "body_en": "Offer hats, shirts, or bags for pretend play. Let them lead the story — unstructured play builds imagination and confidence.",
        "title_he": "התחפשות ומשחק דמיון",
        "body_he": "הציעו כובעים, חולצות או תיקים למשחק דמיון. תנו להם להוביל את הסיפור — משחק חופשי בונה דמיון וביטחון.",
        "media": [],
    },
]

AGE_BANDS: list[tuple[str, int, int]] = [
    ("0_3", 0, 90),
    ("3_6", 90, 180),
    ("6_9", 180, 270),
    ("9_12", 270, 365),
    ("12_18", 365, 548),
    ("18_24", 548, 730),
    ("24plus", 730, 10_000),
]


def age_band_for(age_days: int) -> str:
    for key, start, end in AGE_BANDS:
        if start <= age_days < end:
            return key
    return "24plus"


def seed_routine_items(db) -> None:
    import json

    from tummytime.models import RoutineItem

    existing = {row.key: row for row in db.query(RoutineItem).all()}
    for item in ROUTINE_ITEMS:
        media_json = json.dumps(item.get("media") or [], ensure_ascii=False)
        payload = {
            "days_from": item["days_from"],
            "days_to": item["days_to"],
            "sort": item["sort"],
            "category": item["category"],
            "title_en": item["title_en"],
            "body_en": item["body_en"],
            "title_he": item["title_he"],
            "body_he": item["body_he"],
            "media_json": media_json,
        }
        row = existing.get(item["key"])
        if row is None:
            db.add(RoutineItem(key=item["key"], **payload))
        else:
            for field, value in payload.items():
                setattr(row, field, value)
    db.commit()
