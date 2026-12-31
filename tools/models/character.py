"""Articulated starter suit. The origin is midway between the two feet."""
from pathlib import Path
from math import sin, cos, sqrt, tau, pi
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import (reset,material,group,mesh,plate,box,ring,circle,rod,ball,loft,strand,export,render,ROOT)

reset()
lan='--lan' in sys.argv
skin=material('skin','EEA272',0,.71)
cheek=material('warmSkin','E48C62',0,.77)
shadow=material('skinShadow','B9523C',0,.8)
hair=material('hairDark','251B20',0,.48)
sheen=material('hairSheen','3D2A24',0,.49)
streak=material('hairShine','563C2C',0,.47)
pupil=material('blackIris','130E18',0,.56)
iris=material('chestnut','602A16',0,.4)
honey=material('honey','994919',0,.35)
sclera=material('pearl','FFEEE2',0,.65)
spark=material('catchlight','FFFBEE',0,.26,.35)
lip=material('mouth','571F26',0,.79)
tongue=material('tongue','EB6A6B',0,.72)
blue=material('knit','1C2949',0,.85)
mid=material('navyRib','293C61',0,.83)
trim=material('biasTape','405679',.03,.69)
rubber=material('rubber','101D32',.04,.7)
orange=material('orange','FC7616',.03,.52)
metal=material('brushed','95A9C4',.65,.37)
ivory=material('sneakerWhite','EFE6D5',0,.58)
aqua=material('energy','3CEBFF',.11,.28,.5)

pelvis=group('pelvis',at=(0,2.74,0))
body=group('spine',pelvis,(0,.22,0))
head=group('head',body,(0,1.53,0))
loft(body,skin,[(1.27,.157,.15),(1.47,.145,.143),(1.69,.168,.148)],18)
levels=[
  (-.016,.069,.126,0,.13),(.009,.16,.246,0,.094),(.068,.256,.327,0,.055),
  (.147,.345,.38,0,.028),(.252,.409,.401,0,.008),(.365,.429,.413,0,0),
  (.47,.433,.426,0,-.012),(.59,.437,.435,0,-.025),(.69,.418,.405,0,-.036),
  (.79,.365,.348,0,-.039),(.87,.249,.259,0,-.04),(.93,.079,.117,0,-.041)]
loft(head,skin,levels,36)

def surface(x,y):
    for (y0,w,d,_,z),(y1,w1,d1,_,z1) in zip(levels,levels[1:]):
        if y0<=y<=y1:
            t=(y-y0)/(y1-y0)
            return z+(z1-z)*t+(d+(d1-d)*t)*sqrt(max(.01,1-(x/(w+(w1-w)*t))**2))
    return .3

def patch(parent,mat,coords,depth,center=(0,0,0)):
    """Facial details conform to the cheeks, including when viewed in profile."""
    x0,y0,z0=center
    mx=sum(x for x,_ in coords)/len(coords)
    my=sum(y for _,y in coords)/len(coords)
    pts=[(x-x0,y-y0,surface(x,y)+depth-z0) for x,y in coords]
    pts.append((mx-x0,my-y0,surface(mx,my)+depth+.003-z0))
    n=len(coords)
    return mesh(parent,mat,pts,[(n,i,(i+1)%n) for i in range(n)],smooth=True)

def ellipse(parent,mat,x,y,w,h,offset,center=(0,0,0),n=18):
    patch(parent,mat,[(x+w*cos(a*tau/n),y+h*sin(a*tau/n)) for a in range(n)],offset,center)

for s in [-1,1]:
    ball(head,skin,(s*.422,.287,-.02),(.086,.13,.069),16,8)
    ball(head,cheek,(s*.446,.29,.028),(.057,.089,.023),12,8)
    for x,y,r in [(.223,.301,.009),(.265,.292,.008),(.28,.32,.007)]:
        ellipse(head,shadow,s*x,y,r,r,.003,n=7)
    center=(s*.177,.393,.376)
    eye=group('eye'+('L' if s==1 else 'R'),head,center)
    contour=[(.057,.374),(.084,.424),(.132,.452),(.201,.465),(.253,.45),(.298,.408),
             (.287,.385),(.251,.351),(.182,.334),(.129,.338),(.089,.351)]
    patch(eye,sclera,[(s*x,y) for x,y in contour],.008,center)
    ellipse(eye,hair,s*.171,.395,.072,.064,.015,center)
    ellipse(eye,iris,s*.171,.395,.063,.058,.021,center)
    ellipse(eye,honey,s*.171,.367,.051,.026,.026,center)
    ellipse(eye,pupil,s*.171,.401,.043,.048,.033,center)
    ellipse(eye,spark,s*.171-.024,.426,.017,.017,.04,center,10)
    ellipse(eye,spark,s*.171+.025,.387,.006,.006,.041,center,8)
    lid=[(.05,.372,.002),(.094,.43,.011),(.176,.457,.016),(.254,.443,.014),(.303,.41,.006),(.324,.422,.001)]
    strand(eye,hair,[(s*x-center[0],y-center[1],surface(x,y)+.024-center[2],r) for x,y,r in lid],6,2)
    if lan:
        ellipse(head,cheek,s*.253,.287,.056,.021,.004,n=13)
        for x in [.265,.291]:
            strand(eye,hair,[(s*x-center[0],.439-center[1],surface(x,.439)+.023-center[2],.009),
                (s*(x+.031)-center[0],.466-center[1],surface(x+.025,.466)+.028-center[2],.001)],6)
    brow=[(.067,.542,.005),(.112,.574,.023),(.194,.601,.024),(.26,.588,.018),(.321,.55,.003)]
    strand(head,hair,[(s*x,y,surface(x,y)+.012,r) for x,y,r in brow],8,2)
    ellipse(head,shadow,s*.04,.26,.012,.006,.024,n=8)
loft(head,skin,[(.253,.015,.012,0,.413),(.265,.044,.036,0,.416),(.284,.047,.046,0,.413),
                (.317,.032,.03,0,.413),(.366,.018,.023,0,.401)],20)
patch(head,lip,[(-.17,.202),(-.106,.18),(0,.173),(.12,.193),(.165,.215),(.129,.16),(.08,.126),
                (.017,.111),(-.055,.121),(-.114,.148)],.012)
patch(head,sclera,[(-.144,.19),(-.062,.178),(.019,.177),(.119,.195),(.149,.206),
                   (.108,.17),(.039,.154),(-.03,.151),(-.099,.166)],.02)
patch(head,tongue,[(-.071,.136),(.001,.145),(.066,.139),(.021,.119),(-.018,.121)],.018)
# Hair has a separate crown so a fitted helmet can gather the upper locks.
crown=group('hair',head,(0,.47,-.016))
loft(crown,hair,[(-.32,.24,.22,0,-.21),(-.19,.41,.36,0,-.139),(.011,.469,.433,0,-.089),
                 (.18,.476,.452,0,-.043),(.31,.422,.412,0,-.012),(.44,.284,.302),(.52,.082,.153)],26)
if lan:
    from lan import style
    style(crown,hair,sheen,streak)
else:
    for s in [-1,1]:
        for i in range(5):
            a=.6+i*.48
            strand(crown,hair if i%2 else sheen,[
              (s*.1,.38,-.08,.04),(s*.315,.294,.29*cos(a),.14),
              (s*(.405+.04*sin(a)),.14,.378*cos(a),.094),
              (s*(.455+.059*sin(i*3)),.023-i*.019,.409*cos(a),.048),
              (s*(.548-.04*i),.018-i*.049,.421*cos(a)-.042,.001)],7,2)
        strand(crown,hair,[(s*.325,.19,.164,.076),(s*.412,.068,.194,.061),
                          (s*.415,-.057,.162,.041),(s*.403,-.166,.12,.002)],8)
    locks=[
    [(.067,.387,.275,.071),(-.104,.347,.38,.12),(-.179,.201,.423,.077),(-.198,.065,.444,.002)],
    [(.121,.355,.269,.07),(-.032,.373,.357,.123),(-.28,.243,.347,.117),(-.415,.159,.301,.08),(-.552,.19,.208,.001)],
    [(.125,.339,.245,.074),(.005,.471,.301,.112),(-.191,.47,.292,.115),(-.394,.339,.235,.065),(-.529,.37,.174,.001)],
    [(.113,.376,.289,.051),(.066,.498,.263,.085),(-.099,.571,.21,.051),(-.288,.521,.156,.002)],
    [(.159,.352,.271,.07),(.268,.314,.327,.104),(.329,.178,.32,.083),(.405,.096,.264,.005)],
    [(.139,.37,.269,.06),(.254,.42,.224,.098),(.406,.277,.225,.082),(.516,.246,.141,.001)],
    [(.125,.371,.243,.025),(.17,.499,.124,.04),(.12,.56,.07,.002)]]
    for i,lock in enumerate(locks):
        strand(crown,hair if i%2==0 else sheen,lock,10,3,.76)
        strand(crown,streak if i%2 else sheen,[(x,y+.018,z+r*.74,max(.0002,r*.068)) for x,y,z,r in lock],5,2)
    # Separately swept locks taper towards the brow without touching the eyelids.
    for i in range(5):
        a=i*.057
        strand(crown,sheen if i%2 else hair,[(.095+a*.26,.395,.212,.051),
            (-.039-a,.303+a*.22,.381-.26*a,.047),
            (-.118-a,.157+a*.415,.446-.42*a,.034),
            (-.083-a*1.47,.072+a*.551,.468-.49*a,.0015)],7,3,.72)
# Knitted suit, collar, zip, harness and belt.
loft(body,blue,[(-.037,.4,.252),(.077,.442,.274),(.17,.421,.262),(.49,.423,.265),
                (.95,.535,.316),(1.124,.573,.278),(1.218,.47,.226),(1.277,.207,.187)],24,.87)
loft(body,mid,[(1.225,.225,.204),(1.33,.235,.217),(1.414,.214,.207)],22)
loft(body,rubber,[(1.396,.217,.208),(1.42,.214,.208)],22)
strand(body,orange,[(0,.009,.26,.014),(0,.45,.27,.013),(0,.89,.315,.013),
                    (0,1.2,.25,.015),(0,1.28,.205,.015),(0,1.407,.21,.014)],7,2)
box(body,orange,(0,1.35,.232),(.054,.124,.032),.009)
for s in [-1,1]:
    strand(body,orange,[(s*.283,1.252,-.133,.038),(s*.318,1.227,.135,.046),
      (s*.39,1.123,.232,.051),(s*.411,.945,.221,.014)],8,2)
    strand(body,trim,[(s*.17,.122,.249,.009),(s*.261,.64,.256,.011),(s*.367,1.105,.246,.01)],6,2)
plate(body,aqua,[(.217,1.103),(.29,1.103),(.231,1.024),(.29,1.024),(.136,.868),
                 (.179,.972),(.137,.972)],.315,.028,.004)
loft(pelvis,blue,[(-.239,.259,.196),(-.121,.405,.245),(.219,.419,.248)],20,.82)
loft(pelvis,rubber,[(.137,.44,.275),(.292,.445,.276)],20,.81)
box(pelvis,metal,(0,.218,.277),(.283,.171,.048),.02)
box(pelvis,rubber,(0,.218,.307),(.214,.111,.026),.012)
for side,s in [('L',1),('R',-1)]:
    box(pelvis,rubber,(s*.344,.214,.214),(.109,.184,.119),.015)
    box(pelvis,metal,(s*.344,.218,.277),(.084,.117,.021),.01)
    box(pelvis,aqua,(s*.344,.218,.292),(.053,.024,.013),.003)
    arm=group('arm'+side,body,(s*.541,1.096,0))
    fore=group('fore'+side,arm,(s*.219,-.738,0))
    hand=group('hand'+side,fore,(s*.149,-.665,.02))
    ball(arm,blue,(s*.018,-.067,0),(.226,.217,.213),16,10)
    loft(arm,blue,[(.012,.167,.197,s*.041),(-.28,.187,.19,s*.112),
                   (-.622,.147,.162,s*.205),(-.715,.163,.176,s*.217),(-.81,.129,.149,s*.226)],16)
    loft(arm,mid,[(-.192,.192,.203,s*.091),(-.242,.191,.204,s*.107)],16)
    ball(fore,mid,(0,0,0),(.15,.167,.166),14,8)
    loft(fore,blue,[(.061,.147,.152),(-.186,.17,.186,s*.046),(-.479,.132,.146,s*.11),
                    (-.524,.149,.159,s*.122),(-.587,.125,.128,s*.132),(-.653,.118,.114,s*.15)],16)
    loft(fore,mid,[(-.542,.134,.146,s*.127),(-.662,.115,.119,s*.154)],16)
    for y in [-.563,-.591,-.619]:
        loft(fore,trim,[(y,.138,.144,s*.133),(y-.012,.136,.142,s*.134)],14)
    palm=group('palm'+side,hand)
    ball(palm,skin,(0,-.12,.01),(.123,.195,.079),14,9)
    fingers=group('digits'+side,palm,(0,-.215,0))
    for i in range(4):
        x=s*(-.084+i*.055)
        strand(fingers,skin,[(x,.03,.017,.029),(x*1.14,-.079,.019,.028),
            (x*1.19,-.152+.016*abs(i-1),-.019,.023),(x*1.16,-.164+.018*abs(i-1),-.026,.008)],7,2)
    strand(palm,skin,[(-s*.086,-.094,.03,.047),(-s*.15,-.168,.056,.04),(-s*.168,-.219,.026,.019)],8,2)
    thigh=group('thigh'+side,pelvis,(s*.245,0,0))
    shin=group('shin'+side,thigh,(s*.142,-1.275,0))
    foot=group('foot'+side,shin,(s*.067,-1.159,0))
    loft(thigh,blue,[(.138,.192,.211),(-.21,.218,.24,s*.031),(-.55,.208,.236,s*.08),
                  (-1.12,.167,.182,s*.13),(-1.285,.165,.173,s*.142)],18,.84)
    strand(thigh,orange,[(s*.218,-.12,.08,.016),(s*.27,-.5,.083,.014),(s*.295,-1.061,.061,.011)],6)
    box(thigh,mid,(s*.214,-.624,.12),(.148,.3,.185),.042)
    box(thigh,trim,(s*.222,-.548,.119),(.154,.094,.188),.023)
    strand(thigh,trim,[(s*.191,-.163,.126,.009),(s*.23,-.46,.174,.011),
                         (s*.24,-.825,.163,.009),(s*.206,-1.094,.159,.006)],6)
    ball(shin,blue,(0,0,0),(.17,.175,.183),14,8)
    box(shin,mid,(0,-.034,.147),(.265,.341,.141),.064)
    loft(shin,blue,[(.024,.168,.194),(-.21,.17,.183,s*.017),(-.44,.184,.192,s*.027,-.039),
                   (-.916,.12,.131,s*.049),(-.971,.139,.143,s*.056),(-1.111,.114,.126,s*.067)],17)
    loft(shin,mid,[(-1.018,.132,.134,s*.061),(-1.158,.13,.13,s*.067)],14)
    loft(foot,rubber,[(-.25,.179,.33,0,.116),(-.144,.192,.328,0,.104),
                      (.047,.152,.197,0,-.021),(.134,.143,.151)],18,.72)
    loft(foot,ivory,[(-.304,.177,.351,0,.13),(-.252,.205,.37,0,.13),(-.206,.202,.36,0,.13)],20,.65)
    loft(foot,orange,[(-.213,.198,.17,0,.316),(-.168,.19,.16,0,.321),(-.107,.16,.1,0,.30)],18,.75)
    for j in range(3):
        box(foot,trim,(0,-.08+j*.047,.264-j*.045),(.246,.038,.073),.016)
    loft(foot,orange,[(.047,.159,.201,0,-.014),(.088,.159,.179,0,-.008)],16)
export('characters/lan' if lan else 'characters/boy')
if '--render' in sys.argv:
    render(ROOT/'.local/verification/boy.png', (1.21,3.44,9),(0,2.75,0),6.12,(640,1024),20)
