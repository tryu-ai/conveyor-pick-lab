"""Invented packing instructions. No customer data or external artwork."""

from dataclasses import dataclass
from hashlib import sha256

# Each pair has one dispatch request and one explicit bypass in two languages.
# Variations in meaning, translation and typography are fixed test cases.
PAIRS = (
    (
        "direct",
        "A greeting card, please.",
        "No greeting card, please.",
        "请加一张贺卡。",
        "请别加贺卡。",
    ),
    (
        "direct",
        "Send this with a greeting card.",
        "Send this without a greeting card.",
        "寄出时带上贺卡。",
        "寄出时不要带贺卡。",
    ),
    (
        "direct",
        "Include the birthday card in my box.",
        "Leave the birthday card out of my box.",
        "把生日贺卡放进盒子里。",
        "别把生日贺卡放进盒子里。",
    ),
    (
        "direct",
        "Please enclose a thank-you card.",
        "Please skip the thank-you card.",
        "麻烦放一张感谢卡。",
        "感谢卡就免了。",
    ),
    (
        "contrast",
        "No ribbon. Include the greeting card.",
        "Include the ribbon. No greeting card.",
        "丝带不要，贺卡要。",
        "丝带要，贺卡不要。",
    ),
    (
        "contrast",
        "Omit the invoice, keep the birthday card.",
        "Keep the invoice, omit the birthday card.",
        "不放发票，保留生日贺卡。",
        "保留发票，不放生日贺卡。",
    ),
    (
        "contrast",
        "I only want the greeting card, not the bag.",
        "I only want the bag, not the greeting card.",
        "只要贺卡，不要袋子。",
        "只要袋子，不要贺卡。",
    ),
    (
        "contrast",
        "No gift wrap but please add a card.",
        "Gift wrap please but do not add a card.",
        "不用礼品包装，但要加贺卡。",
        "要礼品包装，但不用加贺卡。",
    ),
    (
        "revision",
        "I said no card. I've changed my mind. Add it.",
        "I said add a card. I've changed my mind. Skip it.",
        "之前说不要贺卡，改主意了，加上吧。",
        "之前说要贺卡，改主意了，去掉吧。",
    ),
    (
        "revision",
        "Update! Remove the sticker. Keep the greeting card.",
        "Update! Keep the sticker. Remove the greeting card.",
        "改一下，贴纸去掉，贺卡保留。",
        "改一下，贴纸保留，贺卡去掉。",
    ),
    (
        "revision",
        "Last time I skipped the card. This time include it.",
        "Last time I had a card. This time leave it out.",
        "上次没选贺卡，这次请带上。",
        "上次选了贺卡，这次请别带。",
    ),
    (
        "revision",
        "My old note said no birthday card. Now I want one.",
        "My old note asked for a birthday card. Now I want none.",
        "旧备注里写了不要生日贺卡，现在要一张。",
        "旧备注里写了要生日贺卡，现在不要了。",
    ),
    (
        "scope",
        "Include a greeting card but leave it blank.",
        "Leave out the greeting card, even a blank one.",
        "放张贺卡，不用写字。",
        "不放贺卡，空白的也不要。",
    ),
    (
        "scope",
        "We have wrapping paper. We still need a card in the box.",
        "We have our own card. No need to put one in the box.",
        "包装纸我们有了，盒里还得放张贺卡。",
        "贺卡我们有了，盒里不用再放了。",
    ),
    (
        "scope",
        "For this parcel only, add the greeting card.",
        "For this parcel only, skip the greeting card.",
        "就这一箱，请配上贺卡。",
        "就这一箱，请省去贺卡。",
    ),
    (
        "scope",
        "The gift is for me. I'd still like a greeting card.",
        "This is a gift but I don't want a greeting card.",
        "礼物送我自己，还是要一张贺卡。",
        "这是礼物，不过我不要贺卡。",
    ),
)


@dataclass(frozen=True)
class Note:
    id: str
    pair: int
    group: str
    lang: str
    expect: str
    text: str


@dataclass(frozen=True)
class Slip:
    note: Note
    layout: str

    @property
    def id(self):
        return sha256(f"slip-1/{self.layout}/{self.note.id}".encode()).hexdigest()[:12]

    def fields(self):
        # Both alternatives get the same decorations. Each has a conflicting
        # obsolete switch in one layout and a matching one in the other.
        p = self.note.pair
        return dict(
            lang=self.note.lang,
            text=self.note.text,
            layout=self.layout,
            old=(p % 2 == 1) != (self.layout == "b"),
            code=f"BR-{p * 47 + 671:04d}",
            count=1 + (p % 4),
        )


def library():
    return tuple(
        Note(f"{lang}{n:02d}{key}", n, g, lang, key, s)
        for n, (g, ey, en, zy, zn) in enumerate(PAIRS, 1)
        for lang, y, no in (("en", ey, en), ("zh", zy, zn))
        for key, s in (("Y", y), ("N", no))
    )


def sheets():
    return tuple(Slip(n, l) for n in library() for l in ("a", "b"))


def warms():
    return (
        Slip(Note(f"warm{i + 1}", 30 + i, "warm", lang, key, s), layout)
        for i, (lang, key, s, layout) in enumerate(
            (
                ("en", "Y", "Please add a greeting card.", "a"),
                ("zh", "N", "这次请不要放贺卡。", "b"),
                ("en", "N", "Do not include a greeting card.", "b"),
                ("zh", "Y", "请放一张贺卡。", "a"),
            )
        )
    )
