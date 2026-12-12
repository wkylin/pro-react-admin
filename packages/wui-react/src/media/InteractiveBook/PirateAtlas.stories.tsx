import type { Meta, StoryObj } from '@storybook/react'
import InteractiveBook, { type BookPage } from './index'
import frontCover from './pirate-cover.webp'
import backCover from './pirate-back-cover.webp'
import foreEdge from './pirate-fore-edge.webp'
import spine from './pirate-spine.webp'
import harbor from './pirate-harbor.webp'
import map from './pirate-treasure-map.webp'
import blackTide from './pirate-black-tide.webp'
import shipwrecks from './pirate-shipwrecks.webp'
import lighthouse from './pirate-lighthouse.webp'
import moonPool from './pirate-moon-pool.webp'
import moonCave from './pirate-moon-cave.webp'
import homeward from './pirate-homeward.webp'
import bottleHarbor from './pirate-bottle-harbor.webp'
import nightPursuit from './pirate-night-pursuit.webp'
import lighthouseKeys from './pirate-lighthouse-keys.webp'
import caveReunion from './pirate-cave-reunion.webp'
import contentsCompass from './pirate-contents-compass.webp'
import contentsIsland from './pirate-contents-island.webp'
import afterwordSunset from './pirate-afterword-sunset.webp'
import colophonJournal from './pirate-colophon-journal.webp'
import colophonSextant from './pirate-colophon-sextant.webp'
import shipDeck from './pirate-ship-deck.webp'
import chartRoom from './pirate-chart-room.webp'
import blackStorm from './pirate-black-storm.webp'
import wreckBay from './pirate-wreck-bay.webp'
import wreckLog from './pirate-wreck-log.webp'
import lighthouseStairs from './pirate-lighthouse-stairs.webp'
import lighthouseEscape from './pirate-lighthouse-escape.webp'
import moonMirror from './pirate-moon-mirror.webp'
import stoneDoor from './pirate-stone-door.webp'
import caveTreasure from './pirate-cave-treasure.webp'
import caveEscape from './pirate-cave-escape.webp'
import homewardDawn from './pirate-homeward-dawn.webp'
import newMap from './pirate-new-map.webp'
import endpaperCoast from './pirate-endpaper-coast.webp'
import prologueMessage from './pirate-prologue-message.webp'
import blackTideBell from './pirate-black-tide-bell.webp'
import lighthouseBell from './pirate-lighthouse-bell.webp'
import moonKey from './pirate-moon-key.webp'
import caveRisingWater from './pirate-cave-rising-water.webp'
import harborReunion from './pirate-harbor-reunion.webp'
import contentsStars from './pirate-contents-stars.webp'
import contentsChart from './pirate-contents-chart.webp'
import contentsLighthouse from './pirate-contents-lighthouse.webp'
import jacketPanorama from './pirate-jacket-panorama.webp'
import styles from './pirateAtlasDemo.module.less'
type Chapter = {
  title: string
  paragraphs: string[]
}

// Each chapter supplies related scenes for both faces and any automatically generated continuation pages.
const chapters: Chapter[] = [
  {
    title: '序章：瓶中的海图',
    paragraphs: [
      '雾港的钟敲响第十三下时，海上没有一艘船归来。',
      '码头尽头，少女艾琳从浪里捞起一只玻璃瓶。瓶口封着黑蜡，蜡上压着一枚古怪的印记：一只眼睛，一道弯月。',
      '瓶里是一卷羊皮纸。纸上画着一座孤岛，四周布满暗礁；一条红色虚线从岛的西岸绕进山谷，终点却被一团焦黑的墨迹遮住了。',
      '羊皮纸背面只有一行字：“当黑潮退去，让月光照进海的眼睛。”',
      '艾琳认得那枚印记。十年前，她的父亲、航海家乔纳斯曾带着同样的印记出海，寻找传说中的失落之岛。从此，他的船和船上的人都没有回来。',
      '而今天，是他失踪整整十年的日子。',
    ],
  },
  {
    title: '第一章：无旗之船',
    paragraphs: [
      '港口有个传说：失落之岛藏着一座海盗金库。许多船曾寻找它，却在一片名为黑潮的海域消失。',
      '艾琳带着海图来到“海鸦号”前，找到了退隐的老船长霍克。霍克看过海图，脸色变了。',
      '“这不是去岛上的路，”他说，“这是从岛上逃出来的路。”他指着虚线旁的三个记号：断裂的灯塔、鲸骨形的礁石和一枚空心圆。“倒着走，才能进去。”',
      '艾琳请求他带自己出海。霍克沉默许久，终于答应。他认识乔纳斯，也曾是那艘失踪船上的领航员。',
      '十年前，乔纳斯把他送上一艘小艇，让他带着船员离开。霍克最后一次回头，看见乔纳斯独自站在船尾，身后是正在合拢的浓雾。',
      '三天后，海鸦号离开雾港。船刚驶出海湾，一艘没有旗帜的黑船便从远处跟了上来。',
      '“那是‘黑牙号’。”霍克放下望远镜，“它的船长巴雷特找这座岛，已经找了二十年。”',
    ],
  },
  {
    title: '第二章：黑潮',
    paragraphs: [
      '第七天夜里，海水变成了墨一样的黑色。罗盘不停旋转，风向也在顷刻间改变。远处的浪里，几座残破的船桅忽隐忽现，像伸出海面的手。',
      '黑牙号追了上来。炮声穿透浓雾，一枚炮弹擦过海鸦号的船尾，砸碎了栏杆。',
      '艾琳攥紧海图，忽然发现纸上的墨迹正在渗开。被海水浸湿的空白处，浮现出一道细小的银线，从鲸骨礁石旁穿过。',
      '“船长，向左！”她喊道。',
      '霍克猛转舵轮。海鸦号贴着一排暗礁驶过，船底几乎擦到礁尖。黑牙号跟着转向，船身却撞上了浅滩。雾中传来木板断裂的巨响。',
      '“它暂时追不上了。”霍克说。可他话音未落，前方传来了钟声。',
      '咚。咚。咚。浓雾深处，一座断裂的灯塔缓缓显现。塔顶早已没有灯火，钟声却还在响。',
    ],
  },
  {
    title: '第三章：沉船湾',
    paragraphs: [
      '灯塔后面是一处安静的海湾。数十艘沉船搁在浅水里，有的船身长满珊瑚，有的只剩下锈蚀的船锚。它们的船头都朝着同一个方向：岛中央那座被云遮住的山。',
      '艾琳在其中发现了一艘熟悉的船。“晨星号。”那是父亲的船。',
      '船身已经破裂，但船长室还留在水面上。艾琳爬进去，在一只上锁的铜盒里找到了父亲的航海日志，以及半枚银色钥匙。',
      '日志的最后一页写着：“巴雷特想用岛上的财宝买一支舰队。我毁掉了进入金库的机关，并把钥匙分成两半。一半留在船上，另一半藏在岛上的灯塔里。',
      '“如果你找到了这里，不要相信钟声。钟声响起的时候，海水正在上涨。”',
      '艾琳抬起头，望向海湾入口。钟声又响了。水面正漫过晨星号的甲板。',
    ],
  },
  {
    title: '第四章：灯塔里的钥匙',
    paragraphs: [
      '艾琳和霍克赶回灯塔，顺着盘旋的石阶往上爬。',
      '塔内没有人，墙壁却刻满了潮汐的刻度。风从破损的窗洞灌进来，推动一根系着铜钟的绳索。每当涨潮时，海水托起塔下的浮木，铜钟便会响起。',
      '塔顶的钟架下，嵌着一块画有弯月的石板。艾琳把银钥匙放进凹槽。石板弹开，露出另一半钥匙。两半合在一起，正好是一只眼睛的形状。',
      '就在这时，塔下传来脚步声。巴雷特追来了。黑牙号虽然搁浅，他却带着几个手下乘小艇绕过了暗礁。他抽出弯刀，挡住出口。',
      '“把钥匙给我。”他说，“你父亲守了十年的东西，今天终于归我了。”',
      '艾琳看了一眼窗外。海水已经淹没灯塔的底层，霍克的小艇正在浪中碰撞。她把海图抛向巴雷特。海风卷起羊皮纸，巴雷特伸手去抓。趁他分神，霍克拉响铜钟，震耳的钟声在塔中回荡。',
      '两人冲下石阶，跳进小艇。巴雷特追到门口时，一道浪正好涌进灯塔，逼得他连连后退。',
    ],
  },
  {
    title: '第五章：海的眼睛',
    paragraphs: [
      '傍晚，艾琳和霍克抵达岛中央。山脚下有一片圆形的水潭，潭中央立着一块巨石。巨石上刻着一只闭合的眼睛，眼角有一道月牙形的凹痕。',
      '“海的眼睛。”艾琳说。她将钥匙插进凹痕，石门却纹丝不动。',
      '此时天边升起一轮残月。艾琳想起羊皮纸背后的话：当黑潮退去，让月光照进海的眼睛。',
      '他们等到午夜。潮水缓缓退去，水潭中的石柱露出水面。月光落在石柱顶端的一枚铜镜上，反射到巨石的眼睛里。艾琳转动钥匙。石门在低沉的轰鸣声中打开。',
      '门后是一座天然洞窟。金银币和珠宝堆满石台，古老的航海仪器散落其间；洞窟尽头，还停着一艘小船，船上亮着一盏灯。',
      '一个头发花白的男人正从船上走下来。他举起灯，看见艾琳，手中的灯几乎掉在地上。“艾琳？”',
    ],
  },
  {
    title: '第六章：父亲的选择',
    paragraphs: [
      '乔纳斯还活着。十年前，他毁掉机关后被困在岛上。黑潮只在特定时日退去，每次退潮，他都试着离开，但通往外海的水道早已被沉船堵住。',
      '后来，他找到岛上旧海盗留下的小船和食物，在灯塔与洞窟之间生活。他把海图装进瓶子，趁黑潮退去时放入海中。十年来，他放出了无数只瓶子，只有这一只抵达了雾港。',
      '“为什么一直守着这里？”艾琳问。乔纳斯望向石台上的财宝。“这座金库是海盗们抢来的。巴雷特想用它造战船，征服沿岸的港口。我不能让他得到它。”',
      '他们把尽可能多的金币和航海日志搬上小船，准备离开。就在此时，巴雷特带人闯进洞窟。他抢过银钥匙，奔向石台。霍克想拦，却被他推倒在地。',
      '巴雷特大笑着打开一只铁箱。箱盖掀起的瞬间，他脚下的石台猛地一沉。洞窟里的水开始上涨。',
      '“那是海盗留下的机关！”乔纳斯喊道，“放下箱子！”巴雷特不肯松手。他把金币往怀里塞，直到冰冷的海水漫过膝盖，才惊恐地扔下箱子。可石门已经开始关闭。',
      '艾琳划着小船驶到门边，向巴雷特伸出手。“上船！”巴雷特犹豫了一瞬，抓住她的手。四个人挤在小船上，沿着水流冲出石门。身后，洞窟轰然合拢，浪花将最后一线月光吞没。',
    ],
  },
  {
    title: '尾声：新的航线',
    paragraphs: [
      '黎明时，黑潮退去，一条清澈的水道出现在沉船之间。海鸦号带着他们驶向雾港。巴雷特被交给了港口守卫；带回来的金币则由各港口清点，归还给曾被海盗劫掠的人们。',
      '艾琳把父亲的航海日志和那张羊皮纸海图放进一只木盒。她发现，海图的背面还有一小片墨迹，先前一直藏在封蜡下面。',
      '那是一座更远的岛，旁边画着一艘小船。乔纳斯看着那幅图，笑了。',
      '“这条航线，我还没有走过。”',
      '艾琳将海图重新卷好，望向港口外的海。风正从远方吹来。',
    ],
  },
]
const pageBackground = (image: string) =>
  `linear-gradient(rgb(28 24 20 / 38%), rgb(28 24 20 / 38%)), url("${image}") center / cover no-repeat`
const chapterImages = [
  [bottleHarbor, chartRoom, prologueMessage],
  [nightPursuit, shipDeck, blackTide],
  [blackStorm, lighthouseEscape, blackTideBell],
  [shipwrecks, wreckBay, wreckLog],
  [lighthouse, lighthouseKeys, lighthouseStairs, lighthouseBell],
  [moonPool, moonMirror, stoneDoor, moonKey],
  [moonCave, caveReunion, caveTreasure, caveEscape, caveRisingWater],
  [homewardDawn, newMap, harborReunion],
]
const pages: BookPage[] = chapters.map((chapter, index) => {
  const midpoint = Math.ceil(chapter.paragraphs.length / 2)
  const renderText = (paragraphs: string[]) => (
    <div className={styles.prose}>
      {paragraphs.map((paragraph, paragraphIndex) => (
        <p key={paragraphIndex}>{paragraph}</p>
      ))}
    </div>
  )
  return {
    pageNumber: index + 1,
    title: chapter.title,
    background: chapterImages[index].map(pageBackground),
    content: renderText(chapter.paragraphs.slice(0, midpoint)),
    backContent: renderText(chapter.paragraphs.slice(midpoint)),
  }
})
const meta: Meta<typeof InteractiveBook> = {
  title: 'Components/Stateless/InteractiveBook/羊皮卷航海日志',
  component: InteractiveBook,
  parameters: {
    layout: 'fullscreen',
  },
}
export default meta
type Story = StoryObj<typeof InteractiveBook>
export const PirateAtlas: Story = {
  name: '黑潮与失落之岛',
  render: (args) => (
    <div className={styles.stage}>
      <header className={styles.heading}>
        <span className={styles.eyebrow}>AN ILLUSTRATED SEA ADVENTURE</span>
        <h1>黑潮与失落之岛</h1>
        <p>一张漂流的海图，一艘无旗的船，一段被海雾藏起的往事。</p>
      </header>
      <InteractiveBook {...args} className={styles.book} />
    </div>
  ),
  args: {
    bookTitle: '黑潮与失落之岛',
    width: 340,
    height: 500,
    mode: 'auto',
    enableSound: false,
    enableKeyboard: true,
    /* The ruler is an authoring affordance; the demo keeps it visible so the
       jacket position/size sliders can be inspected. */
    showJacketRulers: true,
    pages,
    design: {
      frontCover: {
        image: frontCover,
        label: 'THE LOST ISLAND',
        subtitle: '一段古老的航海寻宝故事',
        publisher: '航海者的藏书',
        style: 'illustrated',
        layout: 'centered',
        color: '#493025',
        titleColor: '#fff0c7',
        textColor: '#fff0c7',
        accentColor: '#d5af6a',
        textured: true,
      },
      backCover: {
        image: backCover,
        label: 'THE VOYAGE BEGINS',
        title: '让月光照进海的眼睛',
        content: <p>一张海图穿越十年的风浪。艾琳循着父亲留下的线索驶入黑潮，也驶向一座无人归来的岛。</p>,
        style: 'illustrated',
        titleColor: '#fff0c7',
        textColor: '#fff0c7',
        accentColor: '#d5af6a',
      },
      spine: {
        style: 'ornate',
        jointArtwork: true,
        color: '#493025',
        background: `linear-gradient(90deg, rgb(30 18 11 / 38%), transparent 24% 76%, rgb(30 18 11 / 38%)), url("${spine}") center / 100% 100% no-repeat`,
        textColor: '#ead6a2',
      },
      paper: {
        color: '#ead9b2',
        background: pageBackground(map),
        padding: 'clamp(12px, 4vw, 28px)',
        matterBackgrounds: {
          contents: [contentsCompass, contentsIsland, contentsStars, contentsChart, contentsLighthouse].map(
            pageBackground
          ),
          contentsEnd: '#243633',
          textEnd: pageBackground(harborReunion),
          afterword: pageBackground(afterwordSunset),
          colophon: [colophonJournal, colophonSextant].map(pageBackground),
        },
        textColor: '#ead9b8',
        mutedColor: '#ead9b8',
        ruleColor: '#bfa77c',
        fontFamily: "'Songti SC', 'Noto Serif CJK SC', Georgia, serif",
        thickness: 30,
        foreEdgeImage: foreEdge,
      },
      bindingPages: {
        defaults: {
          pattern: 'ornamental',
          backgroundColor: '#e6d1a6',
          color: '#ead9b8',
          accentColor: '#967348',
        },
        frontInsideCover: {
          label: 'A VOYAGE INTO THE UNKNOWN',
          title: '献给每一位航海者',
          content: <p>愿你在海雾中，也能找到属于自己的航线。</p>,
          background: pageBackground(harbor),
          plateBackground: 'transparent',
        },
        frontEndpaper: {
          title: '向未知的海出发',
          background: pageBackground(map),
        },
        backEndpaper: {
          title: '下一段航程',
          background: pageBackground(endpaperCoast),
        },
        backInsideCover: {
          label: 'END OF THE VOYAGE',
          title: '愿风常在你的帆里',
          background: pageBackground(homeward),
          plateBackground: 'transparent',
        },
      },
      jacket: {
        color: '#493025',
        textColor: '#ead6a2',
        artwork: jacketPanorama,
        artworkOverlay: 'rgb(11 34 35 / 30%)',
        height: '35%',
        position: 'bottom',
        front: (
          <div className={styles.jacketFront}>
            <span>THE LOST ISLAND</span>
            <strong>循着海图，向未知出发</strong>
          </div>
        ),
        back: (
          <div className={styles.jacketBack}>
            <span>一段航海寻宝的故事</span>
            <strong>让月光照进海的眼睛</strong>
          </div>
        ),
        frontFlap: {
          label: '开启航程',
          title: '失落海图',
          content: <p>循海图，寻归途。</p>,
          footer: '航海者的藏书',
        },
        backFlap: {
          label: '旅程之后',
          title: '扬帆远航',
          content: <p>愿风常在帆里。</p>,
          footer: 'THE LOST ISLAND',
        },
      },
      binding: {
        spine: 'round',
        boardThickness: 2.5,
        overhang: 5,
        jointWidth: 8,
        headband: {
          color: '#a37c48',
          secondaryColor: '#dfc99a',
        },
        ribbon: {
          color: '#7b4433',
          width: 5,
        },
      },
      frontMatter: {
        sections: [],
      },
      backMatter: {
        title: '旅程之后',
        content: <p>潮水退去，新的航线仍在远方等待。愿每一次翻开这本书，都有一阵来自海上的风。</p>,
      },
    },
  },
}
