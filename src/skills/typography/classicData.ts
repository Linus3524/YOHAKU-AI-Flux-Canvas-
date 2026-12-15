// 「指定一款」用的風格原句：2026-12-14 早上那批好評作品（よはく珈琲、山海茶屋、夏日橘子、提案板）生成時的版本。
// 由 git ba2514d 的 dnaCards.ts、styles.ts 原樣取出，之後改寫通用風格時不要動這份，才能重現當時的效果。
// seedZh 是即夢讚過的原句，當時就是簡體，生成時照用。

export interface ClassicStyleData {
    name: string;
    seedZh?: string;
    skeleton: { zh: string; en: string };
    strokeMods: { zh: string; en: string };
    effects?: { zh: string; en: string };
    usesMotif?: boolean;
}

export const CLASSIC_STYLES: Record<string, ClassicStyleData> = {
    "dna-shared-ligature": {
        "name": "共享借代連體",
        "seedZh": "线条流畅、舒展且具有艺术感，将字体进行抽象变形，似是而非，相邻两个字上一字的末笔是下一字的首笔，相邻字的笔划可以共享借代，使几个文字成为一个紧凑的整体，字与字之间有相互联系的笔划。高级感，扁平化。",
        "skeleton": {
            "zh": "流暢舒展、似是而非的抽象變形骨架",
            "en": "a fluid, expansive, abstractly deformed skeleton — recognisable yet reinvented"
        },
        "strokeMods": {
            "zh": "相鄰兩字中，上一字的末筆就是下一字的首筆，相鄰字的筆畫可以共享借代，讓整組字咬合成一個緊湊的整體，字與字之間有相互連繫的筆畫",
            "en": "between neighbouring characters, the last stroke of one character IS the first stroke of the next; adjacent characters share and borrow strokes so the whole word locks together into one compact emblem, with visible connecting strokes between characters (each character must remain readable)"
        },
        "usesMotif": true
    },
    "dna-sharp-curve-symbol": {
        "name": "銳利×曲線＋符號融入",
        "seedZh": "字体设计富有动感与活力，笔画线条流畅、舒展且具有艺术感，将字体进行抽象变形，相邻字的笔划可以连笔和共用。夸张的笔画弧度，字体造型充满动感且棱角分明，融合尖锐边缘与流畅曲线，营造出大胆、视觉冲击力强的装饰性字体效果，笔画转角圆角处理，部分笔画延伸。",
        "skeleton": {
            "zh": "富有動感、稜角分明的抽象變形骨架",
            "en": "a dynamic, sharply angular, abstractly deformed skeleton"
        },
        "strokeMods": {
            "zh": "誇張的筆畫弧度，融合尖銳邊緣與流暢曲線，筆畫轉角局部圓角、部分筆畫延伸；相鄰字可以連筆共用；部分筆畫自然融入主題幾何符號（例如四角星、意象圖形）",
            "en": "exaggerated stroke arcs that fuse razor-sharp edges with flowing curves, some corners rounded, some strokes extended; neighbours may join; a few strokes naturally turn into small thematic geometric symbols (four-pointed stars or motif shapes)"
        },
        "usesMotif": true
    },
    "dna-soft-sharp-tilt": {
        "name": "柔曲×銳直・動態傾斜",
        "seedZh": "字体笔画融合柔美曲线与锐利直线，曲线飘逸延伸，直线挺拔利落；字形呈横向舒展且略带动态倾斜的布局，字间笔画相互呼应、富有视觉流动感；笔画粗细对比细腻（主笔稳重、辅笔纤细轻盈），线条边缘光滑自然。",
        "skeleton": {
            "zh": "橫向舒展、略帶動態傾斜的骨架",
            "en": "a horizontally stretched skeleton with a slight dynamic slant"
        },
        "strokeMods": {
            "zh": "筆畫融合柔美曲線與銳利直線，曲線飄逸延伸、直線挺拔俐落；字間筆畫相互呼應、有視覺流動感；粗細對比細膩（主筆穩重、輔筆纖細輕盈），邊緣光滑",
            "en": "strokes blend graceful curves with crisp straight lines — curves float and extend, straights stand tall and clean; strokes echo each other across characters with visual flow; refined weight contrast (steady main strokes, light hairline secondary strokes), smooth edges"
        }
    },
    "dna-street-bounce": {
        "name": "潮流跳躍錯落",
        "seedZh": "充满力度与不规则感流动的、跳跃的效果，字体大小变化明显，错落有致排版，部分笔画延长，形态夸张变形，部分笔画带俏皮弧度或独特弯折，字体笔画粗厚醒目，打破常规方块结构。",
        "skeleton": {
            "zh": "粗厚醒目、打破方塊結構的潮流骨架",
            "en": "a bold, chunky streetwear skeleton that breaks the square character grid"
        },
        "strokeMods": {
            "zh": "字的大小變化明顯、上下錯落跳躍排版，部分筆畫誇張延長，部分筆畫帶俏皮弧度或獨特彎折，充滿力度與不規則的流動感；以單一高飽和點綴色做重點",
            "en": "characters vary strongly in size and bounce up and down in a staggered layout; some strokes stretch dramatically, others get playful arcs or unusual sharp bends; energetic and irregular; one high-saturation accent colour used for highlights"
        },
        "usesMotif": true
    },
    "dna-hairline-tall": {
        "name": "極細高瘦・斷筆連筆",
        "seedZh": "高瘦体形搭配极细笔画，轮廓修长清雅，中宫开放，字形拉伸，笔画细如发丝，留白感强，重心偏上，整体构图疏朗轻盈；线条多为直线且粗细均匀，部分笔画有断笔、连笔处理。",
        "skeleton": {
            "zh": "高瘦修長、中宮開放、重心偏上的骨架",
            "en": "a tall, slender skeleton with open inner counters and a high centre of gravity"
        },
        "strokeMods": {
            "zh": "筆畫細如髮絲、粗細均勻、多為直線，字形縱向拉伸、留白感強；部分筆畫做斷筆、部分做連筆，整體疏朗輕盈、優雅知性",
            "en": "hair-thin, even, mostly straight strokes; vertically stretched forms with generous white space; some strokes deliberately broken, some joined; airy, light, elegant and intellectual"
        }
    },
    "dna-light-deconstruct": {
        "name": "實驗光影解構",
        "seedZh": "字体不再是平面的线条，而是由光线构筑的立体结构，某些棱角清晰，某些面则完全融于黑暗，通过光影的渐变来定义形态，现代实验艺术风格，视觉解构感。",
        "skeleton": {
            "zh": "由光線構築的立體結構骨架",
            "en": "a skeleton built from light as a three-dimensional structure"
        },
        "strokeMods": {
            "zh": "字不是平面線條，而是由光構築的立體結構：某些稜角清晰、某些面融入暗部，以光影漸變定義字形，有視覺解構感",
            "en": "the letters are not flat lines but structures built from light: some edges razor-sharp, some faces dissolving into darkness, form defined by gradients of light; experimental and deconstructed"
        },
        "effects": {
            "zh": "光影漸層定義形體，局部高光、局部隱沒，表面平滑無雜點",
            "en": "light gradients define the form, selective highlights and fades, smooth and noise-free"
        }
    },
    "dna-brush-rustic": {
        "name": "書法飛白・拙趣",
        "seedZh": "字体经过独特设计，笔画形态别致，富有中式感与意境美，笔触带飞白与枯笔，朴实拙趣，笔画边缘不规则带有自然磨损，字体不是宋体也不是标准书法字体，风格独特。",
        "skeleton": {
            "zh": "朴實拙趣、帶中式意境的書寫骨架（不是宋體、也不是標準書法字）",
            "en": "a rustic, characterful hand-brushed skeleton with Eastern mood (not a Song typeface, not standard calligraphy)"
        },
        "strokeMods": {
            "zh": "筆觸帶飛白與枯筆，筆畫形態別致、邊緣不規則有自然磨損，字間錯落、拙中帶巧",
            "en": "dry-brush flying-white and frayed strokes, distinctive stroke shapes with irregular, naturally worn edges, slightly staggered characters — clumsy charm with craft"
        }
    },
    "dna-script-signature": {
        "name": "文藝手寫・簽名",
        "seedZh": "现代花体艺术字体，笔画唯美，字形优雅流畅，带有轻微的手写感，字间连笔顺滑无断点，撇捺延长带柔美卷曲装饰，体现自由与文艺气息。",
        "skeleton": {
            "zh": "優雅流暢、帶手寫感的現代花體骨架",
            "en": "an elegant, fluid modern script skeleton with a handwritten feel"
        },
        "strokeMods": {
            "zh": "字間連筆順滑無斷點，撇捺延長並帶柔美捲曲裝飾，筆畫唯美、有自由文藝氣息",
            "en": "smooth, unbroken joins between characters, sweeping strokes extended with soft curling flourishes, beautiful lines with a free, literary spirit"
        }
    },
    "minimal-sans": {
        "name": "極簡無襯線",
        "skeleton": {
            "zh": "比現代黑體更瘦更輕的極簡無襯線骨架，字形方正，重心穩定",
            "en": "an ultra-light minimal sans-serif skeleton, thinner than standard gothic, square and stable proportions"
        },
        "strokeMods": {
            "zh": "筆畫粗細完全一致，刻意拉開字距，轉角俐落，去掉所有多餘筆鋒，呈現大量留白的簡淨感",
            "en": "perfectly uniform stroke weight, generous tracking, crisp corners, all decorative stroke terminals removed, airy and clean"
        }
    },
    "cut-corner": {
        "name": "切角粗黑",
        "skeleton": {
            "zh": "粗壯方正的黑體骨架，字面飽滿",
            "en": "a heavy, square, full-bodied gothic skeleton"
        },
        "strokeMods": {
            "zh": "所有筆畫的轉角與末端統一做 45 度切角，橫豎粗細一致，字距緊湊，形成硬朗現代的品牌字塊",
            "en": "every corner and stroke end is cut at a consistent 45-degree chamfer, uniform weight, tight spacing, forming a solid modern brand block"
        }
    },
    "block-unit": {
        "name": "方塊字塊",
        "skeleton": {
            "zh": "超粗方正黑體，字距接近零",
            "en": "an extra-bold square gothic with near-zero spacing"
        },
        "strokeMods": {
            "zh": "所有字的外輪廓對齊成一個緊密的方塊，相鄰字的橫畫延伸對齊、豎畫盡量共用，整組字讀起來像一個完整的 logo 字塊，而不是分開的單字",
            "en": "all characters align into one tight rectangular block; neighbouring horizontals extend and align, verticals are shared where possible, so the word reads as one compact logo unit rather than separate characters"
        }
    },
    "geo-monoline": {
        "name": "幾何單線",
        "skeleton": {
            "zh": "以等寬細線重構的幾何字形，只用直線、正圓弧與直角構成",
            "en": "a geometric monoline construction using only straight lines, true circular arcs and right angles"
        },
        "strokeMods": {
            "zh": "筆畫寬度完全一致、末端圓頭，點畫改成正圓點，彎鉤改成四分之一圓弧，結構清晰透氣",
            "en": "perfectly even stroke width with round caps, dots become perfect circles, hooks become quarter arcs, open and airy structure"
        }
    },
    "motif-swap": {
        "name": "意象筆畫替換",
        "skeleton": {
            "zh": "細線幾何骨架，筆畫寬度一致",
            "en": "a thin geometric monoline skeleton with even stroke width"
        },
        "strokeMods": {
            "zh": "挑選 2–3 個合適的部件換成意象圖形：例如把「口」換成實心圓形意象、把點畫換成小圓點意象、把草字頭換成葉片形狀；替換後每個字仍清楚可讀，其餘筆畫保持乾淨幾何",
            "en": "replace 2–3 suitable components with motif shapes — e.g. a box radical becomes a solid round motif, dots become small motif circles, a grass radical becomes leaf shapes; every character stays clearly legible and the remaining strokes stay clean and geometric"
        },
        "usesMotif": true
    },
    "negative-cut": {
        "name": "斷筆負空間",
        "skeleton": {
            "zh": "超粗字重的方正骨架",
            "en": "an ultra-bold square skeleton"
        },
        "strokeMods": {
            "zh": "在筆畫上做統一角度的斜切斷口，斷口留白；在較粗的筆畫內挖出小圓孔或意象形狀的負空間，形成第二層圖形",
            "en": "consistent diagonal cuts break the strokes with white gaps; small round or motif-shaped negative-space holes are cut into the thickest strokes as a second graphic layer"
        },
        "usesMotif": true
    },
    "inline": {
        "name": "內線字",
        "skeleton": {
            "zh": "粗壯的圓角黑體骨架",
            "en": "a bold rounded gothic skeleton"
        },
        "strokeMods": {
            "zh": "每一筆的中央都有一條連續的細白內線沿著筆畫走，內線寬度一致、轉角平順，像霓虹管或賽道",
            "en": "a single continuous thin white inline runs through the centre of every stroke, even width and smooth turns, like a neon tube or race track"
        }
    },
    "pixel-grid": {
        "name": "像素格",
        "skeleton": {
            "zh": "以正方形像素網格構成的點陣字",
            "en": "a bitmap letterform built from a strict square pixel grid"
        },
        "strokeMods": {
            "zh": "所有筆畫由等大的正方形像素拼成，斜筆畫用階梯表現，像素之間沒有縫隙也不畫格線",
            "en": "every stroke is assembled from equal square pixels, diagonals rendered as stair steps, no gaps between pixels and no grid lines drawn"
        }
    },
    "mincho-dot": {
        "name": "明朝重構",
        "skeleton": {
            "zh": "高對比的明朝／宋體骨架，橫畫極細、豎畫極粗",
            "en": "a high-contrast Mincho/Song skeleton with hairline horizontals and heavy verticals"
        },
        "strokeMods": {
            "zh": "把橫畫末端的三角形襯線全部改成小圓點，撇畫末端捲成水滴形，字距緊湊，優雅又有現代感",
            "en": "all triangular serifs at horizontal ends become small round dots, left-falling strokes end in teardrop curls, tight spacing, elegant yet modern"
        }
    },
    "hairline-song": {
        "name": "極細宋體",
        "skeleton": {
            "zh": "高瘦的極細宋體骨架，字形縱向拉伸，中宮開放，重心偏上",
            "en": "a tall, condensed hairline Song skeleton, vertically stretched, open inner spaces, high centre of gravity"
        },
        "strokeMods": {
            "zh": "筆畫細如髮絲，保留銳利的三角收筆，少數筆畫延伸成優雅的細長曲線，整體疏朗輕盈",
            "en": "hairline strokes with sharp triangular terminals, a few strokes extend into long elegant curves, overall light and spacious"
        }
    },
    "neo-chinese": {
        "name": "新中式印章",
        "skeleton": {
            "zh": "帶有篆書意味的方正結構，筆畫粗細均勻",
            "en": "a square structure with seal-script flavour and even stroke weight"
        },
        "strokeMods": {
            "zh": "轉折改成方折、弧線拉直，字形填滿方格；右下角搭配一枚朱紅色小方印，整體現代而有東方韻味",
            "en": "turns become square folds, curves are straightened, each character fills its square cell; a small vermilion square seal sits at the lower right, modern with an Eastern feel"
        }
    },
    "brush-run": {
        "name": "行草毛筆",
        "skeleton": {
            "zh": "行草毛筆書法骨架，大小錯落",
            "en": "a running-cursive brush calligraphy skeleton with varied character sizes"
        },
        "strokeMods": {
            "zh": "逆鋒起筆、中鋒側鋒交替，起筆粗重收筆細尖，相鄰筆畫自然連筆，筆畫尾端帶枯筆與飛白，飛白紋理只在筆畫內局部出現",
            "en": "reverse-tip entries, alternating centre and side brush, heavy starts and sharp tapered ends, natural ligatures between strokes, dry-brush flying-white texture only inside the strokes"
        }
    },
    "brush-modern": {
        "name": "現代筆刷",
        "skeleton": {
            "zh": "粗筆刷手寫骨架，向右上傾斜",
            "en": "a bold brush-pen hand-lettered skeleton slanting up to the right"
        },
        "strokeMods": {
            "zh": "筆畫有明顯速度感與粗細變化，收筆甩出細長拖尾，邊緣保留少量乾筆質感但輪廓清楚",
            "en": "strokes show speed and strong thick-thin variation, finishing strokes flick into long thin tails, slight dry-brush edges but clean silhouettes"
        }
    },
    "signature": {
        "name": "簽名連筆",
        "skeleton": {
            "zh": "流暢的草寫連筆骨架",
            "en": "a fluid cursive connected-script skeleton"
        },
        "strokeMods": {
            "zh": "字與字之間用流暢的曲線筆跡連接，像一筆寫完的簽名，筆畫粗細一致，仍要能讀出每個字",
            "en": "characters are joined by flowing curved pen strokes like a single-stroke signature, even line weight, each character still readable"
        }
    },
    "marker-hand": {
        "name": "手寫麥克筆",
        "skeleton": {
            "zh": "圓頭麥克筆手寫骨架，字形略有大小與高低起伏",
            "en": "a round-tip marker handwriting skeleton with slight size and baseline bounce"
        },
        "strokeMods": {
            "zh": "筆畫粗細一致、末端圓潤，帶一點手寫的不完美但整體平衡，點畫可以改成小愛心或小星星",
            "en": "even stroke weight with rounded ends, a touch of handwritten imperfection but balanced overall; dots may become tiny hearts or stars"
        }
    },
    "rounded-pop": {
        "name": "圓體普普",
        "skeleton": {
            "zh": "粗壯圓潤的圓體骨架，字形略寬",
            "en": "a heavy, rounded, slightly wide round-gothic skeleton"
        },
        "strokeMods": {
            "zh": "所有轉角都是大圓角，筆畫末端圓頭，字與字之間可以上下錯落，活潑有彈性",
            "en": "every corner is a large radius, round stroke ends, characters may bounce up and down, playful and springy"
        }
    },
    "bubble-cartoon": {
        "name": "膨脹卡通",
        "skeleton": {
            "zh": "圓滾膨脹的卡通手寫骨架",
            "en": "a puffy, inflated cartoon lettering skeleton"
        },
        "strokeMods": {
            "zh": "筆畫像氣球一樣鼓起、末端圓胖，外圍一圈粗描邊，字邊點綴一兩個小意象插圖",
            "en": "strokes puff up like balloons with chubby ends, a thick outer outline, one or two tiny motif doodles beside the letters"
        },
        "usesMotif": true
    },
    "jelly-3d": {
        "name": "3D 果凍玻璃",
        "skeleton": {
            "zh": "圓潤飽滿的膨脹骨架",
            "en": "a full, rounded, inflated skeleton"
        },
        "strokeMods": {
            "zh": "筆畫本身是立體雕塑造型，而不是平面字貼材質",
            "en": "the strokes themselves are sculpted 3D forms, not flat text with a texture applied"
        },
        "effects": {
            "zh": "正面為半透明果凍玻璃材質，內部有柔和折射與氣泡，邊緣有細亮高光，適度立體擠出與倒角，柔和附著光影，表面平滑無雜點",
            "en": "translucent jelly-glass material with soft internal refraction and tiny bubbles, thin bright rim highlights, moderate extrusion and bevel, soft contact lighting, perfectly smooth surface without noise"
        }
    },
    "inflated-3d": {
        "name": "3D 充氣",
        "skeleton": {
            "zh": "粗圓的膨脹骨架",
            "en": "a bold, rounded inflated skeleton"
        },
        "strokeMods": {
            "zh": "筆畫像充氣塑膠一樣鼓起，接縫處自然內凹",
            "en": "strokes puff up like inflatable plastic, seams naturally pinched inward"
        },
        "effects": {
            "zh": "亮面塑膠質感，柔和漸層與大片光澤高光，輕微陰影，乾淨無雜點",
            "en": "glossy plastic finish, soft gradient shading and large specular highlights, subtle shadow, clean and noise-free"
        }
    },
    "neon-glow": {
        "name": "霓虹燈管",
        "skeleton": {
            "zh": "等寬單線燈管骨架，轉角圓順",
            "en": "an even monoline neon-tube skeleton with smooth rounded turns"
        },
        "strokeMods": {
            "zh": "每一筆都是一根連續的燈管，燈管之間保留斷點，像真的霓虹招牌",
            "en": "each stroke is one continuous tube with small breaks between tubes, like a real neon sign"
        },
        "effects": {
            "zh": "燈管發出明亮的色光，外圍有柔和光暈，光暈只在字的周圍，不擴散到整個畫面",
            "en": "tubes glow brightly with a soft halo that stays close to the letters and does not wash over the whole image"
        }
    },
    "mecha-sharp": {
        "name": "機甲尖銳",
        "skeleton": {
            "zh": "大塊黑色幾何結構的尖銳骨架",
            "en": "a sharp skeleton made of large solid geometric blocks"
        },
        "strokeMods": {
            "zh": "筆畫內部用白色負空間切割出細長切口，加入向右延伸的超長橫筆、銳利三角收筆、斜向連接與局部懸挑結構，冷峻精準有未來感",
            "en": "thin white negative-space slits cut inside the strokes, an extra-long horizontal extending to the right, sharp triangular terminals, diagonal connectors and cantilevered parts — cold, precise and futuristic"
        }
    },
    "circuit": {
        "name": "電路線路",
        "skeleton": {
            "zh": "等寬直角的線性骨架",
            "en": "an even, right-angled linear skeleton"
        },
        "strokeMods": {
            "zh": "筆畫只走水平、垂直與 45 度，末端變成小圓形節點，少數筆畫延伸出去成為電路走線",
            "en": "strokes run only horizontal, vertical or at 45 degrees, ends become small round nodes, a few strokes extend outward as circuit traces"
        }
    },
    "showa-retro": {
        "name": "昭和復古",
        "skeleton": {
            "zh": "昭和時期招牌風格的粗圓骨架，字形略扁",
            "en": "a Showa-era signboard style bold rounded skeleton, slightly wide"
        },
        "strokeMods": {
            "zh": "橫畫向外拉長延伸，部分筆畫末端捲成小圓圈，豎筆略帶弧度，有懷舊喫茶店招牌的味道",
            "en": "horizontals stretch outward, some stroke ends curl into small loops, verticals slightly curved, like a nostalgic Japanese kissaten sign"
        }
    },
    "art-deco": {
        "name": "裝飾藝術",
        "skeleton": {
            "zh": "高瘦挺拔的幾何骨架，對稱感強",
            "en": "a tall, slender, strongly symmetrical geometric skeleton"
        },
        "strokeMods": {
            "zh": "粗筆畫內加入兩到三條平行細線裝飾，轉角使用階梯狀與扇形元素，典雅復古",
            "en": "two or three parallel pinstripes decorate the thick strokes, stepped and fan-shaped details at corners, elegant and vintage"
        }
    },
    "promo-italic": {
        "name": "促銷斜體",
        "skeleton": {
            "zh": "超粗壓縮黑體骨架，整體向右傾斜，重心偏低",
            "en": "an ultra-bold condensed gothic skeleton slanted to the right with a low centre of gravity"
        },
        "strokeMods": {
            "zh": "筆畫厚重飽滿，部分橫畫末端拉成速度線，轉角略帶圓角，強烈衝擊感",
            "en": "heavy, full strokes, some horizontal ends stretch into speed lines, slightly rounded corners, strong impact"
        }
    },
    "sticker-outline": {
        "name": "貼紙厚描邊",
        "skeleton": {
            "zh": "粗壯圓角黑體骨架",
            "en": "a bold rounded gothic skeleton"
        },
        "strokeMods": {
            "zh": "字外圍有兩層平面描邊（內層主色、外層白色），像貼紙一樣，描邊寬度一致、轉角圓順",
            "en": "two flat outlines around the letters (inner in the main colour, outer in white) like a sticker, even outline width, smooth corners"
        }
    }
};
