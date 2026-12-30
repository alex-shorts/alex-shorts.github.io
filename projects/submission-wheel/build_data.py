#!/usr/bin/env python3
"""Old KJV builder. The published page now uses ESV text in data.js. Do not run this unless replacing that text on purpose."""

from __future__ import annotations

import json
from pathlib import Path

KJV_PATH = Path("/tmp/bible/en_kjv.json")
OUT = Path(__file__).with_name("data.js")

BOOKS = {
    "Matt": "Matthew",
    "Mark": "Mark",
    "Luke": "Luke",
    "Acts": "Acts",
    "Rom": "Romans",
    "1 Cor": "1 Corinthians",
    "2 Cor": "2 Corinthians",
    "Gal": "Galatians",
    "Eph": "Ephesians",
    "Phil": "Philippians",
    "Col": "Colossians",
    "2 Thess": "2 Thessalonians",
    "1 Tim": "1 Timothy",
    "Titus": "Titus",
    "Philem": "Philemon",
    "Heb": "Hebrews",
    "Jas": "James",
    "1 Pet": "1 Peter",
    "Prov": "Proverbs",
}

# lemma, display, gloss
W = {
    "hupotasso": ("hupotasso", "ὑποτάσσω", "arrange under; be subject; submit"),
    "hupotage": ("hupotage", "ὑποταγή", "submission; subjection"),
    "anupotaktos": ("anupotaktos", "ἀνυπότακτος", "not subject; unruly"),
    "hupeiko": ("hupeiko", "ὑπείκω", "yield; submit"),
    "peitharcheo": ("peitharcheo", "πειθαρχέω", "obey one in authority"),
    "peithomai": ("peithomai", "πείθομαι", "be persuaded; obey; yield"),
    "hupakouo": ("hupakouo", "ὑπακούω", "hear under; obey"),
    "hupakoe": ("hupakoe", "ὑπακοή", "obedience; attentive hearing"),
    "shama": ("shama", "שָׁמַע", "hear; heed; obey"),
    "musar": ("musar", "מוּסָר", "instruction; discipline"),
    "tokachath": ("tokachath", "תּוֹכַחַת", "reproof; correction"),
    "yakach": ("yakach", "יָכַח", "correct; reprove"),
    "qashab": ("qashab", "קָשַׁב", "attend; incline the ear"),
    "torah": ("torah", "תּוֹרָה", "teaching; law"),
    "mitsvah": ("mitsvah", "מִצְוָה", "commandment"),
    "yasar": ("yasar", "יָסַר", "discipline; correct"),
    "yare": ("yare", "יָרֵא", "fear; reverence"),
    "melek": ("melek", "מֶלֶךְ", "king"),
    "sar": ("sar", "שַׂר", "prince; ruler"),
    "av": ("av", "אָב", "father"),
    "em": ("em", "אֵם", "mother"),
    "yiqqahah": ("yiqqahah", "יִקְּהָה", "obedience"),
    "eshet": ("eshet", "אֵשֶׁת", "wife; woman"),
    "baal": ("baal", "בַּעַל", "husband; lord"),
    "ishah": ("ishah", "אִשָּׁה", "woman; wife"),
}


def load_kjv():
    raw = json.loads(KJV_PATH.read_text(encoding="utf-8-sig"))
    return {b["name"]: b["chapters"] for b in raw}


def verse_text(kjv, ref):
    book, rest = ref.rsplit(" ", 1)
    ch, vs = rest.split(":")
    name = BOOKS[book]
    text = kjv[name][int(ch) - 1][int(vs) - 1]
    return " ".join(text.split())


def card(ref, words, note=""):
    return {"ref": ref, "words": words, "note": note}


# Each verse appears once. Order inside a category puts the closest parallels side by side.
CATEGORIES = [
    {
        "id": "christ-god",
        "name": "Christ & God",
        "short": "Christ",
        "note": "The same verb hupotasso names all things placed under Christ, and the Son placed under the Father (1 Cor 15:27–28; Eph 1:22; Phil 3:21; Heb 2:8). James 4:7 and Heb 12:9 use hupotasso for people toward God. Christ’s own hupakoe is named in Heb 5:8 and Rom 5:19.",
        "parallels": "1 Cor 15:27–28 · Eph 1:22 · Phil 3:21 · Heb 2:5, 8 · 1 Pet 3:22 · Jas 4:7",
        "verses": [
            card("1 Cor 15:28", ["hupotasso"], "Son subject to the One who subjected all things."),
            card("1 Cor 15:27", ["hupotasso"], "All things put under his feet."),
            card("Eph 1:22", ["hupotasso"], "All things under his feet; head over the church."),
            card("Phil 3:21", ["hupotasso"], "Power to subdue all things to himself."),
            card("Heb 2:8", ["hupotasso", "anupotaktos"], "Nothing left that is not put under him."),
            card("Heb 2:5", ["hupotasso"], "The world to come not put in subjection to angels."),
            card("1 Pet 3:22", ["hupotasso"], "Angels, authorities, and powers made subject to him."),
            card("Jas 4:7", ["hupotasso"], "Submit yourselves to God."),
            card("Heb 12:9", ["hupotasso"], "Be in subjection to the Father of spirits."),
            card("Rom 8:7", ["hupotasso"], "The carnal mind is not subject to the law of God."),
            card("Rom 10:3", ["hupotasso"], "Not submitted to the righteousness of God."),
            card("Heb 5:8", ["hupakoe"], "The Son learned obedience by what he suffered."),
            card("Heb 5:9", ["hupakouo"], "Salvation to all them that obey him."),
            card("Rom 5:19", ["hupakoe"], "By the obedience of one."),
            card("Acts 5:32", ["peitharcheo"], "The Holy Ghost given to them that obey him."),
            card("Heb 11:8", ["hupakouo"], "Abraham obeyed when he was called."),
            card("Phil 2:12", ["hupakouo"], "As ye have always obeyed."),
            card("2 Cor 10:5", ["hupakoe"], "Every thought brought to the obedience of Christ."),
            card("1 Pet 1:2", ["hupakoe"], "Unto obedience and sprinkling of the blood of Jesus Christ."),
        ],
    },
    {
        "id": "marriage-women",
        "name": "Marriage & women",
        "short": "Wives",
        "note": "Wives are told to hupotasso in Eph 5:22, 24, Col 3:18, Titus 2:5, and 1 Pet 3:1, 5. 1 Tim 2:11 uses the noun hupotage. 1 Cor 14:34 uses hupotasso of women in the churches. 1 Pet 3:6 uses hupakouo of Sarah and Abraham. Proverbs names the wife’s relation to her husband without the Greek verb.",
        "parallels": "Eph 5:22, 24 · Col 3:18 · Titus 2:5 · 1 Pet 3:1, 5 · 1 Tim 2:11 · 1 Cor 14:34",
        "verses": [
            card("Eph 5:22", ["hupotasso"], "KJV follows the Textus Receptus, which reads hupotassesthe here. Some early manuscripts omit the verb and carry it from 5:21."),
            card("Eph 5:24", ["hupotasso"], "As the church is subject unto Christ, so the wives."),
            card("Col 3:18", ["hupotasso"], "Wives, submit yourselves unto your own husbands."),
            card("1 Pet 3:1", ["hupotasso"], "Wives, be in subjection to your own husbands."),
            card("1 Pet 3:5", ["hupotasso"], "Holy women, being in subjection unto their own husbands."),
            card("Titus 2:5", ["hupotasso"], "Obedient to their own husbands."),
            card("1 Pet 3:6", ["hupakouo"], "Sara obeyed Abraham, calling him lord."),
            card("1 Tim 2:11", ["hupotage"], "Learn in silence with all subjection."),
            card("1 Cor 14:34", ["hupotasso"], "Commanded to be under obedience, as also saith the law."),
            card("Prov 12:4", ["eshet", "baal"], "A virtuous woman is a crown to her husband."),
            card("Prov 19:14", ["ishah"], "A prudent wife is from the LORD."),
            card("Prov 18:22", ["ishah"], "Whoso findeth a wife findeth a good thing."),
            card("Prov 31:10", ["eshet"], "Who can find a virtuous woman?"),
            card("Prov 31:11", ["baal"], "The heart of her husband doth safely trust in her."),
            card("Prov 31:12", ["baal"], "She will do him good and not evil."),
            card("Prov 31:26", ["torah"], "In her tongue is the law of kindness."),
            card("Prov 31:28", ["baal"], "Her husband also, and he praiseth her."),
            card("Prov 31:30", ["ishah", "yare"], "A woman that feareth the LORD, she shall be praised."),
        ],
    },
    {
        "id": "parents-children",
        "name": "Parents & children",
        "short": "Parents",
        "note": "Children are told to hupakouo in Eph 6:1 and Col 3:20. Luke 2:51 uses hupotasso of Jesus toward his parents. 1 Tim 3:4 uses hupotage of children in the household. Titus 1:6 uses anupotaktos of children who are unruly. Proverbs uses shama, musar, and the names of father and mother.",
        "parallels": "Eph 6:1 · Col 3:20 · Luke 2:51 · 1 Tim 3:4 · Prov 1:8 · Prov 6:20 · Prov 23:22",
        "verses": [
            card("Eph 6:1", ["hupakouo"], "Children, obey your parents in the Lord."),
            card("Col 3:20", ["hupakouo"], "Children, obey your parents in all things."),
            card("Luke 2:51", ["hupotasso"], "Jesus was subject unto them."),
            card("1 Tim 3:4", ["hupotage"], "Having his children in subjection with all gravity."),
            card("Titus 1:6", ["anupotaktos"], "Faithful children, not accused of riot or unruly."),
            card("1 Pet 1:14", ["hupakoe"], "As obedient children."),
            card("Prov 1:8", ["shama", "musar", "torah", "av", "em"], "Hear the instruction of thy father, and the law of thy mother."),
            card("Prov 6:20", ["mitsvah", "torah", "av", "em"], "Keep thy father’s commandment, and the law of thy mother."),
            card("Prov 4:1", ["shama", "musar", "av"], "Hear, ye children, the instruction of a father."),
            card("Prov 13:1", ["musar", "shama", "av"], "A wise son heareth his father’s instruction."),
            card("Prov 15:5", ["musar", "tokachath", "av"], "A fool despiseth his father’s instruction."),
            card("Prov 23:22", ["shama", "av", "em"], "Hearken unto thy father, and despise not thy mother."),
            card("Prov 10:1", ["av", "em"], "A wise son maketh a glad father."),
            card("Prov 15:20", ["av", "em"], "A foolish man despiseth his mother."),
            card("Prov 17:25", ["av"], "A foolish son is a grief to his father."),
            card("Prov 19:26", ["av", "em"], "He that wasteth his father, and chaseth away his mother."),
            card("Prov 20:20", ["av", "em"], "Whoso curseth his father or his mother."),
            card("Prov 23:25", ["av", "em"], "Thy father and thy mother shall be glad."),
            card("Prov 28:24", ["av", "em"], "Whoso robbeth his father or his mother."),
            card("Prov 29:15", ["tokachath", "em"], "A child left to himself bringeth his mother to shame."),
            card("Prov 29:17", ["yasar"], "Correct thy son, and he shall give thee rest."),
            card("Prov 30:11", ["av", "em"], "A generation that curseth their father, and doth not bless their mother."),
            card("Prov 30:17", ["av", "yiqqahah", "em"], "Despiseth to obey his mother."),
            card("Prov 31:1", ["melek", "yasar", "em"], "The prophecy that his mother taught him."),
        ],
    },
    {
        "id": "masters-servants",
        "name": "Masters & servants",
        "short": "Masters",
        "note": "Servants are told to hupotasso in Titus 2:9 and 1 Pet 2:18, and to hupakouo in Eph 6:5 and Col 3:22. Rom 6:16 uses both hupakouo and hupakoe of yielding as servants. The household codes sit next to the wife and child codes in Ephesians and Colossians.",
        "parallels": "Titus 2:9 · 1 Pet 2:18 · Eph 6:5 · Col 3:22 · Rom 6:16",
        "verses": [
            card("Titus 2:9", ["hupotasso"], "Servants to be obedient unto their own masters."),
            card("1 Pet 2:18", ["hupotasso"], "Servants, be subject to your masters."),
            card("Eph 6:5", ["hupakouo"], "Servants, be obedient to them that are your masters."),
            card("Col 3:22", ["hupakouo"], "Servants, obey in all things your masters."),
            card("Rom 6:16", ["hupakouo", "hupakoe"], "His servants ye are to whom ye obey."),
            card("Philem 1:21", ["hupakoe", "peithomai"], "Having confidence in thy obedience. Peitho here is confidence; hupakoe is the obedience named."),
            card("Prov 14:35", ["melek"], "The king’s favour is toward a wise servant."),
        ],
    },
    {
        "id": "government-rulers",
        "name": "Government & rulers",
        "short": "Rulers",
        "note": "Rom 13:1, 5, Titus 3:1, and 1 Pet 2:13 use hupotasso of governing powers. Titus 3:1 also uses peitharcheo, to obey magistrates. Acts 5:29 uses peitharcheo when the apostles set obeying God beside obeying men. Proverbs 24:21 sets fear of the LORD beside fear of the king.",
        "parallels": "Rom 13:1, 5 · Titus 3:1 · 1 Pet 2:13 · Acts 5:29 · Prov 24:21",
        "verses": [
            card("Rom 13:1", ["hupotasso"], "Let every soul be subject unto the higher powers."),
            card("Rom 13:5", ["hupotasso"], "Ye must needs be subject."),
            card("Titus 3:1", ["hupotasso", "peitharcheo"], "Subject to principalities and powers, to obey magistrates."),
            card("1 Pet 2:13", ["hupotasso"], "Submit yourselves to every ordinance of man."),
            card("Acts 5:29", ["peitharcheo"], "We ought to obey God rather than men."),
            card("1 Tim 1:9", ["anupotaktos"], "The law is for the lawless and disobedient."),
            card("Titus 1:10", ["anupotaktos"], "Many unruly and vain talkers."),
            card("Prov 24:21", ["yare", "melek"], "Fear thou the LORD and the king."),
            card("Prov 24:22", ["yare"], "Their calamity shall rise suddenly."),
            card("Prov 8:15", ["melek"], "By me kings reign."),
            card("Prov 8:16", ["sar"], "By me princes rule."),
            card("Prov 16:10", ["melek"], "A divine sentence is in the lips of the king."),
            card("Prov 16:12", ["melek"], "The throne is established by righteousness."),
            card("Prov 16:13", ["melek"], "Righteous lips are the delight of kings."),
            card("Prov 16:14", ["melek"], "The wrath of a king is as messengers of death."),
            card("Prov 16:15", ["melek"], "In the light of the king’s countenance is life."),
            card("Prov 19:12", ["melek"], "The king’s wrath is as the roaring of a lion."),
            card("Prov 20:2", ["melek"], "The fear of a king is as the roaring of a lion."),
            card("Prov 20:8", ["melek"], "A king that sitteth in the throne of judgment."),
            card("Prov 20:26", ["melek"], "A wise king scattereth the wicked."),
            card("Prov 21:1", ["melek"], "The king’s heart is in the hand of the LORD."),
            card("Prov 22:11", ["melek"], "The king shall be his friend."),
            card("Prov 25:6", ["melek"], "Put not forth thyself in the presence of the king."),
        ],
    },
    {
        "id": "elders-leaders",
        "name": "Elders & church leaders",
        "short": "Elders",
        "note": "Heb 13:17 joins peithomai (obey) with hupeiko (submit) toward those who have the rule. 1 Cor 16:16 uses hupotasso toward fellow workers. 1 Cor 14:32 uses hupotasso of prophets toward prophets. 1 Pet 5:5, younger to elder, sits in the next category because the same verse also says all of you be subject one to another.",
        "parallels": "Heb 13:17 · 1 Cor 16:16 · 1 Cor 14:32 · 1 Pet 5:5",
        "verses": [
            card("Heb 13:17", ["peithomai", "hupeiko"], "Obey them that have the rule over you, and submit yourselves."),
            card("1 Cor 16:16", ["hupotasso"], "Submit yourselves unto such, and to every one that helpeth with us."),
            card("1 Cor 14:32", ["hupotasso"], "The spirits of the prophets are subject to the prophets."),
            card("2 Cor 7:15", ["hupakoe"], "He remembereth the obedience of you all."),
            card("2 Cor 10:6", ["hupakoe"], "When your obedience is fulfilled."),
            card("2 Thess 3:14", ["hupakouo"], "If any man obey not our word by this epistle."),
            card("Acts 27:21", ["peitharcheo"], "Ye should have hearkened unto me."),
        ],
    },
    {
        "id": "one-another",
        "name": "One another & the younger",
        "short": "One another",
        "note": "Eph 5:21 and 1 Pet 5:5 both use hupotasso with one another. 1 Pet 5:5 also uses hupotasso of the younger toward the elder. Eph 5:21 stands immediately before the wife command in 5:22. Gal 2:5 uses hupotage of yielding to false brothers.",
        "parallels": "Eph 5:21 · 1 Pet 5:5 · Eph 5:22 · Gal 2:5",
        "verses": [
            card("Eph 5:21", ["hupotasso"], "Submitting yourselves one to another in the fear of God."),
            card("1 Pet 5:5", ["hupotasso"], "Younger, submit yourselves unto the elder. All of you be subject one to another."),
            card("Gal 2:5", ["hupotage"], "We gave place by subjection, no, not for an hour."),
            card("1 Pet 1:22", ["hupakoe"], "Purified your souls in obeying the truth."),
            card("Acts 5:36", ["peithomai"], "As many as obeyed him, were scattered."),
            card("Acts 5:37", ["peithomai"], "As many as obeyed him, were dispersed."),
        ],
    },
    {
        "id": "creation-powers",
        "name": "Creation & spiritual powers",
        "short": "Powers",
        "note": "Hupotasso is used of demons and spirits in Luke 10:17, 20, and of creation in Rom 8:20. Hupakouo is used of winds, sea, and unclean spirits obeying Jesus. 1 Pet 3:22, angels and powers subject to Christ, is in Christ & God because the one they are under is Christ.",
        "parallels": "Luke 10:17, 20 · Rom 8:20 · Mark 1:27 · Matt 8:27 · 1 Pet 3:22",
        "verses": [
            card("Luke 10:17", ["hupotasso"], "The devils are subject unto us through thy name."),
            card("Luke 10:20", ["hupotasso"], "The spirits are subject unto you."),
            card("Mark 1:27", ["hupakouo"], "He commandeth even the unclean spirits, and they do obey him."),
            card("Rom 8:20", ["hupotasso"], "The creature was made subject to vanity."),
            card("Matt 8:27", ["hupakouo"], "Even the winds and the sea obey him."),
            card("Mark 4:41", ["hupakouo"], "Even the wind and the sea obey him."),
            card("Luke 8:25", ["hupakouo"], "He commandeth even the winds and water, and they obey him."),
            card("Luke 17:6", ["hupakouo"], "It should obey you."),
            card("Jas 3:3", ["peithomai"], "Bits in the horses’ mouths, that they may obey us."),
        ],
    },
    {
        "id": "instruction-correction",
        "name": "Instruction & correction",
        "short": "Instruction",
        "note": "Proverbs joins shama (hear, heed) with musar (instruction) and tokachath (reproof). The New Testament uses hupakouo and peithomai of obeying the gospel and the truth, and hupakoe of obedience to the faith. These are the hearing-and-yielding words beside the household codes.",
        "parallels": "Prov 1:8 · Prov 4:1 · Prov 12:1 · Prov 15:32 · Rom 10:16 · Gal 5:7 · 2 Cor 9:13",
        "verses": [
            card("Prov 4:10", ["shama"], "Hear, O my son, and receive my sayings."),
            card("Prov 4:13", ["musar"], "Take fast hold of instruction."),
            card("Prov 4:20", ["qashab"], "Attend to my words; incline thine ear."),
            card("Prov 5:1", ["qashab"], "Attend unto my wisdom."),
            card("Prov 5:7", ["shama"], "Hear me now therefore, O ye children."),
            card("Prov 5:12", ["musar", "tokachath"], "How have I hated instruction, and my heart despised reproof."),
            card("Prov 5:13", ["shama"], "Have not obeyed the voice of my teachers."),
            card("Prov 7:24", ["shama"], "Hearken unto me now therefore, O ye children."),
            card("Prov 8:32", ["shama"], "Hearken unto me, O ye children."),
            card("Prov 8:33", ["shama", "musar"], "Hear instruction, and be wise."),
            card("Prov 8:34", ["shama"], "Blessed is the man that heareth me."),
            card("Prov 1:23", ["tokachath"], "Turn you at my reproof."),
            card("Prov 1:25", ["tokachath"], "Ye would none of my reproof."),
            card("Prov 1:30", ["tokachath"], "They despised all my reproof."),
            card("Prov 1:33", ["shama"], "Whoso hearkeneth unto me shall dwell safely."),
            card("Prov 3:11", ["musar", "tokachath"], "Despise not the chastening of the LORD."),
            card("Prov 3:12", ["yakach", "av"], "Whom the LORD loveth he correcteth, even as a father the son."),
            card("Prov 6:23", ["mitsvah", "torah", "tokachath", "musar"], "Reproofs of instruction are the way of life."),
            card("Prov 9:8", ["yakach"], "Rebuke a wise man, and he will love thee."),
            card("Prov 10:17", ["musar", "tokachath"], "He that refuseth reproof erreth."),
            card("Prov 12:1", ["musar", "tokachath"], "He that hateth reproof is brutish."),
            card("Prov 12:15", ["shama"], "He that hearkeneth unto counsel is wise."),
            card("Prov 13:18", ["musar", "tokachath"], "He that regardeth reproof shall be honoured."),
            card("Prov 15:10", ["musar", "tokachath"], "He that hateth reproof shall die."),
            card("Prov 15:12", ["yakach"], "A scorner loveth not one that reproveth him."),
            card("Prov 15:31", ["shama", "tokachath"], "The ear that heareth the reproof of life."),
            card("Prov 15:32", ["musar", "shama", "tokachath"], "He that heareth reproof getteth understanding."),
            card("Prov 15:33", ["musar"], "The fear of the LORD is the instruction of wisdom."),
            card("Prov 19:20", ["shama", "musar"], "Hear counsel, and receive instruction."),
            card("Prov 19:25", ["yakach"], "Reprove one that hath understanding."),
            card("Prov 19:27", ["shama", "musar"], "Cease, my son, to hear the instruction that causeth to err."),
            card("Prov 22:17", ["shama"], "Bow down thine ear, and hear the words of the wise."),
            card("Prov 23:12", ["musar"], "Apply thine heart unto instruction."),
            card("Prov 23:19", ["shama"], "Hear thou, my son, and be wise."),
            card("Prov 25:12", ["shama"], "A wise reprover upon an obedient ear."),
            card("Prov 27:5", ["tokachath"], "Open rebuke is better than secret love."),
            card("Prov 28:9", ["shama", "torah"], "He that turneth away his ear from hearing the law."),
            card("Prov 29:1", ["tokachath"], "He, that being often reproved hardeneth his neck."),
            card("Rom 1:5", ["hupakoe"], "For obedience to the faith among all nations."),
            card("Rom 6:12", ["hupakouo"], "That ye should obey it in the lusts thereof."),
            card("Rom 6:17", ["hupakouo"], "Ye have obeyed from the heart that form of doctrine."),
            card("Rom 10:16", ["hupakouo"], "They have not all obeyed the gospel."),
            card("Rom 15:18", ["hupakoe"], "To make the Gentiles obedient."),
            card("Rom 16:19", ["hupakoe"], "Your obedience is come abroad unto all men."),
            card("Rom 16:26", ["hupakoe"], "Made known to all nations for the obedience of faith."),
            card("Rom 2:8", ["peithomai"], "Do not obey the truth, but obey unrighteousness."),
            card("Gal 3:1", ["peithomai"], "That ye should not obey the truth. KJV follows the Textus Receptus; some manuscripts omit this clause."),
            card("Gal 5:7", ["peithomai"], "Who did hinder you that ye should not obey the truth?"),
            card("2 Cor 9:13", ["hupotage"], "Your professed subjection unto the gospel of Christ."),
            card("Acts 6:7", ["hupakouo"], "A great company of the priests were obedient to the faith."),
            card("2 Thess 1:8", ["hupakouo"], "Them that obey not the gospel of our Lord Jesus Christ."),
            card("Acts 23:21", ["peithomai"], "Do not thou yield unto them."),
        ],
    },
]

LEFT_OUT = [
    {
        "ref": "Acts 12:13",
        "reason": "hupakouo here means Rhoda came to answer the door, not submission to authority.",
    },
    {
        "ref": "Peitho / peithomai outside the obey sense",
        "reason": "Most uses of G3982 mean persuade, trust, believe, or have confidence (for example Acts 17:4, Rom 8:38, Heb 13:18). Only the obey/yield uses are on the wheel: Acts 5:36–37, Acts 23:21, Rom 2:8, Gal 3:1, Gal 5:7, Heb 13:17, Jas 3:3.",
    },
    {
        "ref": "1 Corinthians 11:3",
        "reason": "The verse speaks of headship. It does not use hupotasso, hupotage, hupakouo, or the other submission words tracked here.",
    },
    {
        "ref": "Ephesians 5:23, 25–33; Colossians 3:19; 1 Peter 3:7",
        "reason": "These verses sit beside the submission commands and name the husband’s duty. They do not themselves use the submission words.",
    },
    {
        "ref": "Proverbs humility verses such as 3:34, 16:19, 22:4, 29:23",
        "reason": "They speak of humility and pride. They do not use the hearing, instruction, parent, king, or wife words that mark the Proverbs rows.",
    },
]


def main():
    kjv = load_kjv()
    seen = set()
    categories = []
    for cat in CATEGORIES:
        verses = []
        for item in cat["verses"]:
            ref = item["ref"]
            if ref in seen:
                raise SystemExit(f"duplicate ref {ref}")
            seen.add(ref)
            words = []
            for key in item["words"]:
                lemma, display, gloss = W[key]
                words.append({"id": lemma, "display": display, "gloss": gloss, "label": key})
            verses.append(
                {
                    "ref": ref,
                    "text": verse_text(kjv, ref),
                    "words": words,
                    "note": item["note"],
                }
            )
        categories.append(
            {
                "id": cat["id"],
                "name": cat["name"],
                "short": cat["short"],
                "note": cat["note"],
                "parallels": cat["parallels"],
                "verses": verses,
            }
        )

    payload = {
        "title": "Submission in Context",
        "translation": "KJV",
        "translationNote": "King James Version, public domain. Greek and Hebrew labels follow Strong’s numbering.",
        "categories": categories,
        "leftOut": LEFT_OUT,
        "counts": {
            "categories": len(categories),
            "verses": sum(len(c["verses"]) for c in categories),
        },
    }
    OUT.write_text(
        "window.SUBMISSION_DATA = " + json.dumps(payload, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )
    print(f"wrote {OUT} · {payload['counts']['verses']} verses · {payload['counts']['categories']} categories")
    for c in categories:
        print(f"  {c['name']}: {len(c['verses'])}")


if __name__ == "__main__":
    main()
