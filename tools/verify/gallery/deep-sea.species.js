// 深海水体的物种清单（图库采集器 sheet.html?set=deep-sea 读取）。
// specimen = 场景里已画物种的标本键；shape = 剪影同形组。
window.HOLO_GALLERY_SET = {
  id: 'deep-sea',
  title: '深海',
  species: [
    // ---- 场景已画的 6 个物种 ----
    { sci: 'Melanocetus johnsonii', common: 'humpback anglerfish', zh: '深海鮟鱇鱼', page: 'Humpback anglerfish', specimen: 'angler', search: 'Melanocetus johnsonii filetype:bitmap', pick: 'Humpback anglerfish.png' },
    { sci: 'Pelagia noctiluca', shape: 'jellyfish', common: 'mauve stinger', zh: '夜光游水母', page: 'Pelagia noctiluca', specimen: 'jelly', pick: 'Mauve Stinger' },
    { sci: 'Myctophum punctatum', common: 'spotted lanternfish', zh: '灯笼鱼', page: 'Myctophum punctatum', specimen: 'lantern', pick: 'Myctophum punctatum2' },
    { sci: 'Somniosus microcephalus', common: 'Greenland shark', zh: '格陵兰鲨', page: 'Greenland shark', specimen: 'greenland', pick: 'okeanos' },
    { sci: 'Regalecus glesne', common: 'giant oarfish', zh: '皇带鱼', page: 'Giant oarfish', specimen: 'oarfish', search: 'oarfish filetype:bitmap', pick: 'Oarfish smithsonian' },
    { sci: 'Architeuthis dux', common: 'giant squid', zh: '大王乌贼', page: 'Giant squid', specimen: 'squid', search: 'Architeuthis dux filetype:bitmap', pick: 'Giant Squid NASA' },

    // ---- 深海同生态干扰项（20 种，共 26 种供 K=18 抽题） ----
    { sci: 'Chauliodus sloani', common: "Sloane's viperfish", zh: '蝰鱼', page: "Sloane's viperfish", pick: 'Chauliodus sloani.jpg' },
    { sci: 'Anoplogaster cornuta', common: 'common fangtooth', zh: '尖牙鱼', page: 'Common fangtooth', pick: 'Anoplogaster cornuta SI' },
    { sci: 'Malacosteus niger', common: 'stoplight loosejaw', zh: '黑巨口鱼', page: 'Stoplight loosejaw', pick: 'Malacosteus niger (black)' },
    { sci: 'Chlamydoselachus anguineus', common: 'frilled shark', zh: '皱鳃鲨', page: 'Frilled shark', search: 'Chlamydoselachus anguineus filetype:bitmap', pick: 'Chlamydoselachus anguineus1' },
    { sci: 'Mitsukurina owstoni', common: 'goblin shark', zh: '哥布林鲨', page: 'Goblin shark', pick: 'Mitsu.JPG' },
    { sci: 'Hexanchus griseus', common: 'bluntnose sixgill shark', zh: '灰六鳃鲨', page: 'Bluntnose sixgill shark', search: 'Hexanchus griseus filetype:bitmap', pick: 'FMIB 46035' },
    { sci: 'Psychrolutes marcidus', common: 'blobfish', zh: '水滴鱼', page: 'Psychrolutes marcidus', pick: 'Psychrolutes marcidus.jpg' },
    { sci: 'Vampyroteuthis infernalis', common: 'vampire squid', zh: '吸血鬼乌贼', page: 'Vampire squid', pick: 'MBNMS' },
    { sci: 'Grimpoteuthis', common: 'dumbo octopus', zh: '小飞象章鱼', page: 'Grimpoteuthis', pick: 'Dumbo-hires' },
    { sci: 'Eurypharynx pelecanoides', common: 'pelican eel', zh: '吞噬鳗', page: 'Pelican eel', pick: 'Eurypharynx pelecanoides SI' },
    { sci: 'Macropinna microstoma', common: 'barreleye', zh: '管眼鱼', page: 'Macropinna microstoma', pick: 'Barreleye-fish GoK' },
    { sci: 'Argyropelecus gigas', common: 'giant hatchetfish', zh: '深海斧头鱼', page: 'Marine hatchetfish', pick: 'Argyropelecus aculeatus' },
    { sci: 'Chimaera monstrosa', common: 'rabbit fish', zh: '大西洋银鲛', page: 'Rabbit fish', pick: '100578086 Chimaera monstrosa' },
    { sci: 'Latimeria chalumnae', common: 'coelacanth', zh: '矛尾鱼', page: 'West Indian Ocean coelacanth', pick: 'West Indian Ocean Coelacanth' },
    { sci: 'Bathynomus giganteus', common: 'giant isopod', zh: '大王具足虫', page: 'Giant isopod', pick: 'Bathynomus giganteus hi-res' },
    { sci: 'Macrocheira kaempferi', common: 'Japanese spider crab', zh: '甘氏巨螯蟹', page: 'Japanese spider crab', pick: 'Spider crab at manila' },
    { sci: 'Riftia pachyptila', common: 'giant tube worm', zh: '深海巨型管虫', page: 'Riftia pachyptila', pick: 'Ver tubicole' },
    { sci: 'Nautilus pompilius', common: 'chambered nautilus', zh: '鹦鹉螺', page: 'Chambered nautilus', search: 'Nautilus pompilius aquarium filetype:bitmap', pick: 'Nautilus pompilius (detail)' },
    { sci: 'Physeter macrocephalus', common: 'sperm whale', zh: '抹香鲸', page: 'Sperm whale', pick: 'Sperm whale blowhole Vincze' },
    { sci: 'Mnemiopsis leidyi', common: 'warty comb jelly', zh: '海核桃栉水母', page: 'Mnemiopsis', pick: 'Warty comb jelly' }
  ]
};
