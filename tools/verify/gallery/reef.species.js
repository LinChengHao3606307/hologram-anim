// 珊瑚礁水体的物种清单（图库采集器 sheet.html?set=reef 读取）。
// specimen = 场景里已画物种的标本键；shape = 剪影同形组（同属/同科近缘种剪影无法区分时共用一组）。
window.HOLO_GALLERY_SET = {
  id: 'reef',
  title: '珊瑚礁',
  species: [
    // ---- 场景已画的 10 个物种（6 种珊瑚礁生物 + 4 种常驻观赏鱼 NPC） ----
    { sci: 'Amphiprion ocellaris', shape: 'amphiprion', common: 'ocellaris clownfish', zh: '小丑鱼', page: 'Ocellaris clownfish', specimen: 'clown', pick: 'Ocellaris clownfish.JPG' },
    { sci: 'Paracanthurus hepatus', common: 'regal blue tang', zh: '蓝吊', page: 'Paracanthurus hepatus', specimen: 'tang', search: 'Paracanthurus hepatus filetype:bitmap', pick: 'ZooZürich' },
    { sci: 'Zebrasoma flavescens', common: 'yellow tang', zh: '黄高鳍刺尾鱼', page: 'Yellow tang', specimen: 'ytang', pick: 'Zebrasoma flavescens 01' },
    { sci: 'Chromis viridis', common: 'blue-green chromis', zh: '青魔鱼', page: 'Blue green damselfish', specimen: 'chromis', search: 'Chromis viridis filetype:bitmap', pick: 'mâle nuptial' },
    { sci: 'Pterophyllum scalare', common: 'freshwater angelfish', zh: '神仙鱼', page: 'Pterophyllum', specimen: 'angel', pick: 'scalare adult' },
    { sci: 'Symphysodon', common: 'discus', zh: '七彩神仙鱼', page: 'Symphysodon', specimen: 'discus', pick: 'aequifasciatus (1)' },
    { sci: 'Paracheirodon innesi', common: 'neon tetra', zh: '红绿灯鱼', page: 'Neon tetra', specimen: 'neon', pick: 'NeonTetra' },
    { sci: 'Corydoras paleatus', common: 'peppered corydoras', zh: '鼠鱼', page: 'Corydoras paleatus', specimen: 'cory', pick: 'paleatus 2007' },
    { sci: 'Chelonia mydas', shape: 'cheloniidae', common: 'green sea turtle', zh: '绿海龟', page: 'Green sea turtle', specimen: 'turtle', search: 'Chelonia mydas swimming filetype:bitmap', pick: 'going for the air' },
    { sci: 'Mobula birostris', common: 'giant oceanic manta ray', zh: '蝠鲼', page: 'Giant oceanic manta ray', specimen: 'manta', search: 'Manta birostris filetype:bitmap', pick: 'Oceanic Manta' },

    // ---- 同水体/同生态干扰项（18 种，共 28 种供 K=18 抽题） ----
    { sci: 'Amphiprion clarkii', shape: 'amphiprion', common: "Clark's anemonefish", zh: '双带小丑鱼', page: "Clark's anemonefish", pick: 'Thailand' },
    { sci: 'Zanclus cornutus', common: 'Moorish idol', zh: '角蝶鱼', page: 'Moorish idol', search: 'Zanclus cornutus filetype:bitmap', pick: 'Moorish Idol, North Shore' },
    { sci: 'Chaetodon auriga', common: 'threadfin butterflyfish', zh: '人字蝶', page: 'Threadfin butterflyfish', pick: 'Pez mariposa auriga' },
    { sci: 'Forcipiger flavissimus', common: 'yellow longnose butterflyfish', zh: '黄火箭', page: 'Forcipiger flavissimus', search: 'Forcipiger flavissimus filetype:bitmap', pick: 'Yellow Long' },
    { sci: 'Heniochus acuminatus', common: 'pennant coralfish', zh: '关刀鱼', page: 'Pennant coralfish', pick: 'Pennant coralfish melb' },
    { sci: 'Pomacanthus imperator', common: 'emperor angelfish', zh: '皇后神仙', page: 'Emperor angelfish', pick: 'Pez ángel emperador' },
    { sci: 'Pygoplites diacanthus', common: 'royal angelfish', zh: '蓝嘴新娘', page: 'Royal angelfish', pick: 'Regal angelfish (Pygoplites' },
    { sci: 'Acanthurus achilles', common: 'Achilles tang', zh: '鸡心吊', page: 'Achilles tang', pick: 'Acanthuridae - Acanthurus' },
    { sci: 'Pterois volitans', common: 'red lionfish', zh: '狮子鱼', page: 'Red lionfish', pick: 'Pterois volitans Manado' },
    { sci: 'Synchiropus splendidus', common: 'mandarinfish', zh: '青蛙鱼', page: 'Mandarinfish', pick: 'Luc Viato' },
    { sci: 'Balistoides conspicillum', common: 'clown triggerfish', zh: '小丑炮弹', page: 'Clown triggerfish', pick: 'Aquarium of Gen' },
    { sci: 'Ostracion cubicus', common: 'yellow boxfish', zh: '粒突箱鲀', page: 'Yellow boxfish', pick: 'Kofferfisch' },
    { sci: 'Hippocampus kuda', common: 'common seahorse', zh: '大海马', page: 'Hippocampus kuda', pick: 'Yellow seahorse' },
    { sci: 'Gymnothorax javanicus', common: 'giant moray', zh: '爪哇裸胸鳝', page: 'Giant moray', pick: 'Red Sea' },
    { sci: 'Aetobatus narinari', common: 'spotted eagle ray', zh: '斑点鹰鳐', page: 'Spotted eagle ray', search: 'Aetobatus narinari filetype:bitmap', pick: 'Spotted eagle rays belize' },
    { sci: 'Eretmochelys imbricata', shape: 'cheloniidae', common: 'hawksbill sea turtle', zh: '玳瑁', page: 'Hawksbill sea turtle', search: 'Eretmochelys imbricata filetype:bitmap', pick: 'Hawaii' },
    { sci: 'Carcharhinus melanopterus', common: 'blacktip reef shark', zh: '黑鳍礁鲨', page: 'Blacktip reef shark', search: 'Carcharhinus melanopterus filetype:bitmap', pick: 'Carcharhinus melanopterus rangiroa' },
    { sci: 'Cheilinus undulatus', common: 'humphead wrasse', zh: '苏眉鱼', page: 'Humphead wrasse', pick: 'Napoleon-fish (cropped)' }
  ]
};
