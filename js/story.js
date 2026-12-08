// 藍軍突擊：劇情台詞（2026-12-08 草稿，使用者審稿中）
// 每區一章：intro 在進入該區第一關前播，outro 在第一次打倒該區巨人王後播；ending 在第 100 關過關後播。
// who：abu＝副官阿布、boss＝該區巨人王（名字用 bossName）、demon＝赤天大魔王、narr＝旁白（不顯示頭像）
// fx（選填）：redsky＝天空轉紅、shard＝拿到碎片、bluesky＝天空恢復藍色

export const SPEAKERS = {
  abu:   { name: '副官阿布' },
  demon: { name: '赤天大魔王' },
  narr:  { name: '' },
};

export const FINAL_BOSS_NAME = '赤天大魔王';

export const CHAPTERS = [
  { // 1 夜城
    title: '第一章', name: '天空變紅的那一天', bossName: '黑幫巨人王',
    intro: [
      { who: 'abu', text: '指揮官！醒醒！出大事了！' },
      { who: 'narr', text: '窗外的天空，整片都是紅色的。', fx: 'redsky' },
      { who: 'demon', text: '哈哈哈！藍天，本大王收下了！' },
      { who: 'demon', text: '我把它打成十片，交給十個巨人王看守。想要？自己來拿啊！' },
      { who: 'abu', text: '沒有藍天……那我的珍奶要在哪裡喝！' },
      { who: 'abu', text: '指揮官，藍軍集合完畢！先把這條街的紅軍趕出去！' },
    ],
    outro: [
      { who: 'boss', text: '可惡……老大不會放過你們的……' },
      { who: 'narr', text: '巨人王倒下的地方，一片藍色的碎片亮了起來。', fx: 'shard' },
      { who: 'abu', text: '第一片到手！你看，天空變藍一點點了！' },
      { who: 'abu', text: '碎片在發光……指向沙漠？好熱的感覺，我的珍奶不妙了。' },
    ],
  },
  { // 2 沙漠
    title: '第二章', name: '流沙裡的藍光', bossName: '黃沙巨人王',
    intro: [
      { who: 'abu', text: '熱、熱、熱……指揮官，我的珍奶冰塊全部融化了。' },
      { who: 'abu', text: '碎片的訊號在金字塔底下。紅軍在那裡挖了好大的洞。' },
      { who: 'abu', text: '大家把水壺裝滿，出發！……我是說珍奶壺。' },
    ],
    outro: [
      { who: 'boss', text: '埋得那麼深……還是被你們挖出來了……' },
      { who: 'narr', text: '第二片藍天碎片，從沙子裡浮了上來。', fx: 'shard' },
      { who: 'abu', text: '兩片！下一片在……森林？太好了，終於有樹蔭！' },
    ],
  },
  { // 3 森林
    title: '第三章', name: '會走路的樹', bossName: '綠影巨人王',
    intro: [
      { who: 'abu', text: '這片森林好安靜……指揮官，我們是不是繞回原地了？' },
      { who: 'abu', text: '沒關係，我記得那棵最大的樹，我們剛剛還靠著它休息。' },
      { who: 'abu', text: '……等一下，樹會自己換位置嗎？' },
    ],
    outro: [
      { who: 'boss', text: '我偽裝得這麼好……竟然被一個副官靠著睡午覺……' },
      { who: 'narr', text: '第三片碎片從樹洞裡掉了出來。', fx: 'shard' },
      { who: 'abu', text: '我就說那棵樹怪怪的！……好啦，是我睡著了。' },
    ],
  },
  { // 4 雪原
    title: '第四章', name: '凍住的天空', bossName: '白霜巨人王',
    intro: [
      { who: 'abu', text: '好冷！指揮官，前面那塊大冰塊裡面有藍光！' },
      { who: 'abu', text: '碎片被冰起來了……欸，冰的藍天碎片，拿來做珍奶冰沙應該很好喝吧？' },
      { who: 'narr', text: '指揮官默默地看著阿布。' },
      { who: 'abu', text: '開玩笑的！開玩笑的！全軍前進！' },
    ],
    outro: [
      { who: 'boss', text: '冰……融化了……' },
      { who: 'narr', text: '冰塊裂開，第四片碎片飛回藍軍手中。', fx: 'shard' },
      { who: 'abu', text: '四片了！我沒有偷舔，真的。' },
    ],
  },
  { // 5 火山
    title: '第五章', name: '大魔王的挑釁', bossName: '炎獄巨人王',
    intro: [
      { who: 'demon', text: '喲，藍軍的小傢伙們，拿了四片就很得意嘛？' },
      { who: 'demon', text: '下一片我丟進岩漿裡了。有種就去撈啊！哈哈哈！' },
      { who: 'abu', text: '這傢伙好囂張……指揮官，我們撈給他看！' },
      { who: 'abu', text: '……不過我負責指揮就好，我怕燙。' },
    ],
    outro: [
      { who: 'boss', text: '從岩漿裡……硬搶回去……你們是瘋子嗎……' },
      { who: 'narr', text: '第五片碎片冒著熱氣，還是一樣藍。', fx: 'shard' },
      { who: 'abu', text: '一半了！大魔王，你聽到了嗎？一！半！' },
    ],
  },
  { // 6 深海
    title: '第六章', name: '海也是藍的啊', bossName: '海溝巨人王',
    intro: [
      { who: 'abu', text: '指揮官，我有一個天才的想法。' },
      { who: 'abu', text: '海是藍的對吧？我們把海倒過來掛在天上，不就有藍天了？' },
      { who: 'narr', text: '全軍沉默了三秒。' },
      { who: 'abu', text: '……好，我們下去找碎片。' },
    ],
    outro: [
      { who: 'boss', text: '在海溝最深的地方……你們也找得到……' },
      { who: 'narr', text: '第六片碎片像一條小魚，游進了阿布的口袋。', fx: 'shard' },
      { who: 'abu', text: '六片！而且我發現了，海是海，天空是天空，不能混在一起。' },
    ],
  },
  { // 7 霓虹
    title: '第七章', name: '假的藍天', bossName: '幻彩巨人王',
    intro: [
      { who: 'abu', text: '指揮官快看！天空是藍的！我們成功了！' },
      { who: 'narr', text: '仔細一看，那是一整片藍色的霓虹燈招牌。' },
      { who: 'abu', text: '……假的？紅軍居然用燈做假藍天騙人！太過分了！' },
      { who: 'abu', text: '我剛剛已經開始倒珍奶了耶！' },
    ],
    outro: [
      { who: 'boss', text: '我的燈……我花了好多電費……' },
      { who: 'narr', text: '霓虹燈熄滅後，真正的第七片碎片在黑暗中亮了起來。', fx: 'shard' },
      { who: 'abu', text: '真的就是不一樣，比燈好看一百倍。' },
    ],
  },
  { // 8 天空
    title: '第八章', name: '雲上的破洞', bossName: '天穹巨人王',
    intro: [
      { who: 'abu', text: '我們爬到雲上面了……指揮官，你看上面。' },
      { who: 'narr', text: '紅色的天空上，有一個一個被挖走的洞。' },
      { who: 'abu', text: '原來藍天被挖走是長這樣……' },
      { who: 'abu', text: '……不能再開玩笑了。全軍，把天空補回來！' },
    ],
    outro: [
      { who: 'boss', text: '你們……為什麼這麼拚命……' },
      { who: 'abu', text: '因為藍天又不是大魔王一個人的！' },
      { who: 'narr', text: '第八片碎片飛上天，補起了一個洞。', fx: 'shard' },
    ],
  },
  { // 9 廢墟
    title: '第九章', name: '大魔王的秘密', bossName: '遺跡巨人王',
    intro: [
      { who: 'abu', text: '這裡好像很久以前很熱鬧……地上有好多照片。' },
      { who: 'narr', text: '每一張照片，都是大家在藍天下聚會、野餐、喝飲料。' },
      { who: 'abu', text: '咦，每張照片的角落……都有一個紅紅的身影在偷看。' },
      { who: 'abu', text: '那是……大魔王？' },
    ],
    outro: [
      { who: 'boss', text: '老大他……從來沒有被邀請過……' },
      { who: 'boss', text: '他說，既然藍天下的聚會沒有他，那就不要有藍天……' },
      { who: 'narr', text: '第九片碎片靜靜地亮著。', fx: 'shard' },
      { who: 'abu', text: '……原來是這樣。指揮官，最後一片，我們去找他吧。' },
    ],
  },
  { // 10 魔王城
    title: '第十章', name: '赤天大魔王', bossName: '赤天大魔王',
    intro: [
      { who: 'demon', text: '你們終於來了。九片都被拿走了，很厲害嘛。' },
      { who: 'demon', text: '但最後一片在我身上。想要藍天？打贏我再說！' },
      { who: 'abu', text: '大魔王！我們都知道你的秘密了！' },
      { who: 'abu', text: '打完這一場……我們好好聊聊！全軍，最後一戰！' },
    ],
    outro: [], // 第 100 關過關後直接播 ENDING
  },
];

export const ENDING = {
  title: '終章', name: '藍天回來了',
  lines: [
    { who: 'demon', text: '……我輸了。拿去吧，最後一片。' },
    { who: 'narr', text: '十片碎片一起飛上天，紅色一點一點退去。', fx: 'bluesky' },
    { who: 'abu', text: '藍天……回來了！' },
    { who: 'abu', text: '指揮官，這一天我等好久了。' },
    { who: 'narr', text: '阿布打開一杯珍奶，在藍天下大大地喝了一口。' },
    { who: 'abu', text: '……嗯！果然在藍天下最好喝！' },
    { who: 'narr', text: '大魔王站在遠遠的地方，偷偷看著。' },
    { who: 'abu', text: '喂，大魔王！站那麼遠幹嘛？給你一杯啦。' },
    { who: 'demon', text: '……給、給我的？' },
    { who: 'demon', text: '……好喝。下次……換我請客。' },
    { who: 'narr', text: '藍天下，多了一個新朋友。' },
  ],
};

// 老玩家第一次看到劇情功能時的提示
export const RETURNING_PROMPT = {
  title: '新增劇情！',
  text: '藍軍突擊現在有劇情了。要從頭看到你目前的章節嗎？',
  yes: '看劇情', no: '之後再說',
};
