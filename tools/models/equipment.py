"""Three original suit families, all sized for the same joint coordinate system."""
from pathlib import Path
from math import pi, sin, cos, sqrt, tau
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import (reset, material, group, mesh, plate, box, ring, circle, rod, ball,
                      loft, strand, panel, export, render, ROOT, bridge)

sides=[('L',1),('R',-1)]

def finish(theme):
    global body,white,accent,joint,steel,silver,deep,light,glass,gold,black,lens
    colors={
        'flame':('FF7110','FFF8EA','E34B07','26E8FF'),
        'ocean':('1164D2','C7ECFF','17B3E6','68FFFA'),
        'thunder':('FFB400','354457','FF7A00','FFE465'),
    }
    c,w,a,l=colors[theme]
    body=material('enamel',c,.32,.25)
    white=material('ivory',w,.4,.28)
    accent=material('trim',a,.33,.31)
    joint=material('joint','15233A',.52,.34)
    steel=material('steel','52697C',.71,.28)
    silver=material('alloy','CEDEEC',.77,.25)
    deep=material('groove','273A52',.56,.32)
    light=material('energy',l,.12,.21,1.6)
    lens=material('lens',l,.04,.27,2.3)
    glass=material('visorGlass','081326',.25,.23)
    gold=material('gold','FFAC22',.53,.26)
    black=material('black','060E1C',.17,.36)

def joint_cap(parent,s,x,y,z,r,mat=None):
    for end,m,f in [(.19,joint,1),(.29,steel,.83),(.415,mat or white,.7),(.48,body,.46)]:
        rod(parent,m,(x,y,z),(x+end*r*s,y,z),f*r,16)
    rod(parent,light,(x+.48*r*s,y,z),(x+.503*r*s,y,z),r*.206,12)

def hexpanel(parent,mat,pts,z,d,b=.014,side=1):
    return plate(parent,mat,[(side*x,y) for x,y in pts],z,d,b)

def helmet_shell(parent,mat,amin,amax,low,high,rx,ry,rz,n=24,m=7):
    # Latitude and longitude on a fitted oval helmet, open towards +Z.
    pts=[]
    for thickness in [1,.932]:
        for i in range(n+1):
            a=amin+(amax-amin)*i/n
            for j in range(m+1):
                t=low+(high-low)*j/m
                pts.append((rx*cos(t)*sin(a)*thickness,ry*sin(t)*thickness,rz*cos(t)*cos(a)*thickness))
    faces=[]
    row=m+1
    length=row*(n+1)
    def quad(k,nextk):return (k,k+nextk,k+nextk+length,k+length)
    for i in range(n+1):
        for j in range(m+1):
            k=row*i+j
            if i<n and j<m:
                for offset in [0,length]:
                    a=k+offset
                    faces.append((a,a+1,a+1+row,a+row))
            if i<n and j in (0,m): faces.append(quad(k,row))
            if j<m and i in (0,n): faces.append(quad(k,1))
    return mesh(parent,mat,pts,faces,smooth=True)

def visor(model,theme):
    # Strips share the temple axis. Their radii differ to nest under the forehead.
    for i in range(4):
        strip=group('shield'+str(i),model)
        r=.599+i*.0038
        top=.536-i*.308
        bottom=top-.32
        helmet_shell(strip,glass,-1.022,1.022,bottom,top,r,r+.025,r+.038,24,4)
        for _,s in sides:
            rod(strip,steel,(s*.508,0,0),(s*.51,-.057,.308),.024,8)
            if i==2:
                eye=[(.078,-.151),(.109,-.088),(.196,-.042),(.291,-.024),(.377,-.025),
                     (.321,-.098),(.244,-.135),(.164,-.158)]
                if theme=='ocean':
                    eye=[(.018,-.138),(.092,-.057),(.273,-.031),(.406,-.044),(.339,-.131),(.135,-.146)]
                for scale,mat,lift in [(1.18,joint,.009),(1,lens,.014)]:
                    curve=[(.216+(x-.216)*scale,-.095+(y+.095)*scale) for x,y in eye]
                    pts=[(s*x,y,(r+.038)*sqrt(max(.01,1-(x/r)**2-(y/(r+.025))**2))+lift) for x,y in curve]
                    n=len(pts)
                    pts.append((s*.216,-.095,(r+.038)*sqrt(1-(.216/r)**2-(.095/(r+.025))**2)+lift))
                    mesh(strip,mat,pts,[(n,k,(k+1)%n) for k in range(n)],smooth=True)


def helmet(theme):
    p=group('shell' if theme=='flame' else 'unit')
    head=group('at_head',p,(0,.448,-.036))
    helmet_shell(head,joint,1.004,tau-1.004,-1.12,1.56,.546,.585,.568,22)
    helmet_shell(head,body,1.095,tau-1.095,-.42,1.566,.577,.629,.611,24)
    helmet_shell(head,white,1.057,tau-1.057,-1.135,-.45,.561,.601,.582,24,4)
    helmet_shell(head,body,-1.17,1.17,.61,1.57,.62,.658,.654,24,6)
    helmet_shell(head,joint,-1.08,1.08,.472,.64,.624,.638,.652,20,2)
    helmet_shell(head,white,-1.1,1.1,.51,.635,.659,.659,.68,22,2)
    helmet_shell(head,white,-1.11,1.11,-1.051,-.668,.614,.612,.635,22,3)
    for side,s in sides:
        joint_cap(head,s,s*.512,-.06,-.01,.212)
        # Hinges and visor guide rails sit just outside the moving curved panels.
        rod(head,steel,(s*.517,-.02,.08),(s*.508,.178,.294),.035,9)
        for j in range(6):
            a=tau*j/6
            rod(head,joint,(s*.594,-.06+.125*cos(a),-.01+.125*sin(a)),
                (s*.609,-.06+.125*cos(a),-.01+.125*sin(a)),.014,6)
        hexpanel(head,white,[(.113,.356),(.37,.316),(.47,.204),(.36,.258),(.147,.288)],.522,.193,.014,s)
        # Back shell and the continuous seam under the top dome.
        strand(head,deep,[(s*.557,.147,-.037,.013),(s*.486,.082,-.313,.013),
                         (s*.338,.055,-.495,.013),(s*.211,.036,-.569,.013)],6)
        strand(head,joint,[(s*.522,-.194,-.054,.017),(s*.375,-.218,-.391,.014),
                         (s*.147,-.221,-.537,.014),(0,-.21,-.569,.014)],6)
        strand(head,white,[(s*.543,-.183,.095,.072),(s*.461,-.32,.206,.081),
                          (s*.281,-.419,.364,.062),(s*.126,-.428,.436,.057)],8)
        strand(head,steel,[(s*.47,.18,.266,.038),(s*.454,.257,.336,.043),
                          (s*.36,.313,.443,.038),(s*.195,.345,.552,.021)],7)
        rod(head,steel,(s*.49,.196,.283),(s*.49,.196,.336),.044,10)
        if theme=='flame':
            ear=group('ear'+side)
            e=group('at_head',ear,(s*.376,.859,.001))
            panel(e,body,[(x*s,y,z) for x,y,z in [(-.18,.079,.181),(.12,.361,.048),(.197,-.028,.195),(.055,-.155,.173)]],-.119,.033)
            hexpanel(e,body,[(-.175,.074),(.112,.344),(.186,-.028),(.055,-.14)],.199,.129,.026,s)
            hexpanel(e,joint,[(-.12,.076),(.1,.282),(.148,.008),(.047,-.084)],.21,.065,.019,s)
            hexpanel(e,light,[(-.053,.076),(.088,.204),(.106,.029),(.05,-.025)],.223,.033,.012,s)
        if theme=='ocean':
            hexpanel(head,accent,[(.39,.284),(.57,.291),(.71,.437),(.659,.118),(.54,.033)],.03,.23,.021,s)
            for i in range(3):
                box(head,light,(s*.577,.028+i*.055,-.172-i*.023),(.028,.021,.12),.009)
        if theme=='thunder':
            box(head,body,(s*.34,.382,.005),(.194,.46,.359),.056)
            box(head,steel,(s*.34,.542,.078),(.119,.16,.28),.028)
    hexpanel(head,body,[(-.254,-.097),(-.153,.116),(.153,.116),(.254,-.097),(.139,-.165),(-.139,-.165)],-.526,.096,.018)
    box(head,joint,(0,.078,-.621),(.27,.079,.021),.008)
    box(head,light,(0,.078,-.637),(.197,.041,.018),.006)
    chin=[(-.224,-.395),(-.113,-.375),(-.08,-.344),(.08,-.344),(.113,-.375),
          (.224,-.395),(.119,-.523),(-.119,-.523)]
    hexpanel(head,white if theme!='thunder' else body,chin,.531,.148,.026)
    hexpanel(head,steel,[(-.159,-.456),(.159,-.456),(.123,-.51),(-.123,-.51)],.539,.064,.009)
    hexpanel(head,white,[(-.232,.455),(.232,.455),(.139,.293),(-.139,.293)],.548,.174,.018)
    hexpanel(head,body,[(-.209,.458),(.209,.458),(.111,.311),(-.111,.311)],.566,.209,.025)
    box(head,joint,(0,.389,.566),(.217,.082,.031),.01)
    box(head,light,(0,.389,.588),(.142,.044,.019),.006)
    if theme=='ocean':
        fin=mesh(head,body,[(-.057,.52,.29),(.057,.52,.29),(.047,.558,-.384),
                 (-.047,.558,-.384),(-.021,.91,-.301),(.021,.91,-.301)],
                 [(0,1,2,3),(0,1,5,4),(1,2,5),(2,3,4,5),(0,3,4)],.018)
        for k in range(-2,3):
            x=k*.105
            hexpanel(head,silver,[(x-.048,-.395),(x+.043,-.395),(x,-.297)],.493,.034,.006)
    if theme=='thunder':
        box(head,body,(0,.321,.378),(1.098,.13,.519),.047)
        box(head,steel,(0,.454,.565),(.349,.184,.128),.036)
        box(head,light,(0,.46,.642),(.269,.099,.047),.018)
    else:
        v=group('at_headVisor',group('visor') if theme=='flame' else p,(0,.448,-.036))
        visor(v,theme)

def chest(theme):
    p=group('support')
    chest=group('at_spine',p,(0,.778,.017))
    outline=[(-.52,.278),(-.38,.408),(-.216,.358),(.216,.358),(.38,.408),
             (.52,.278),(.517,-.021),(.412,-.301),(.22,-.42),(-.22,-.42),(-.412,-.301),(-.517,-.021)]
    # Front and back split at the armpits, with a free passage for the pack.
    hexpanel(chest,joint,outline,.344,.202,.039)
    hexpanel(chest,steel,outline,-.164,.162,.041)
    for side,s in sides:
        box(chest,joint,(s*.456,.04,.002),(.126,.368,.476),.04)
        box(chest,white,(s*.342,.389,.038),(.144,.093,.515),.036)
        hexpanel(chest,body,[(.172,.315),(.394,.41),(.571,.247),(.524,-.104),
                            (.334,-.189),(.23,-.086)],.397,.214,.032,s)
        hexpanel(chest,white,[(.245,.337),(.375,.443),(.455,.402),(.389,.319),(.27,.286)],.439,.098,.019,s)
        hexpanel(chest,accent,[(.336,-.147),(.483,-.104),(.432,-.302),(.161,-.448),(.159,-.303)],.362,.198,.018,s)
        hexpanel(chest,black,[(.244,-.207),(.438,-.124),(.391,-.231),(.213,-.303)],.408,.098,.009,s)
        hexpanel(chest,steel,[(.25,-.238),(.417,-.16),(.402,-.19),(.237,-.265)],.412,.034,.003,s)
        if theme=='flame':
            hexpanel(chest,deep,[(.237,.233),(.538,.114),(.551,.135),(.247,.265)],.405,.036,.004,s)
            hexpanel(chest,body,[(.239,.269),(.37,.383),(.562,.246),(.54,.143)],.426,.058,.019,s)
            hexpanel(chest,accent,[(.281,-.113),(.485,-.012),(.525,-.081),(.335,-.177)],.403,.058,.008,s)
            hexpanel(chest,steel,[(.316,.36),(.387,.45),(.484,.373),(.419,.296)],.415,.067,.009,s)
            rod(chest,joint,(s*.413,.349,.432),(s*.413,.349,.452),.046,12)
            rod(chest,silver,(s*.413,.349,.45),(s*.413,.349,.462),.024,6)
        if theme=='ocean':
            for j in range(3):
                hexpanel(chest,light,[(.309,.142-.064*j),(.48,.243-.064*j),
                                      (.478,.269-.064*j),(.311,.176-.064*j)],.407,.016,.003,s)
        if theme=='thunder':
            for j in range(3):
                hexpanel(chest,white,[(.328,.235-.076*j),(.494,.154-.076*j),
                                      (.487,.117-.076*j),(.32,.19-.076*j)],.408,.02,.003,s)
    hexpanel(chest,body,[(-.311,-.145),(.311,-.145),(.165,-.477),(-.165,-.477)],.403,.17,.024)
    hexpanel(chest,body,[(-.237,-.392),(.237,-.392),(.136,-.558),(-.136,-.558)],.338,.127,.02)
    hexpanel(chest,body,[(-.187,.289),(.187,.289),(.144,.424),(-.144,.424)],.421,.088,.017)
    ring(chest,steel,.367,.286,.436,.056,6,.013)
    plate(chest,black,circle(.292,6),.43,.093,.01)
    ring(chest,light,.273,.261,.439,.027,6)
    for k in range(-2,3): box(chest,gold,(k*.045,-.187,.443),(.031,.061,.016),.005)
    for side,s in sides:
        # Segmented waist and an illuminated buckle complete the lower edge of the cuirass.
        hexpanel(chest,accent,[(.377,-.328),(.264,-.401),(.309,-.651),(.361,-.601)],.235,.172,.012,s)
        hexpanel(chest,white,[(.251,-.69),(.434,-.626),(.48,-.738),(.295,-.824)],.259,.409,.024,s)
        hexpanel(chest,joint,[(.078,-.68),(.342,-.698),(.321,-.812),(.079,-.794)],.326,.092,.009,s)
        hexpanel(chest,light,[(.163,-.715),(.267,-.726),(.265,-.758),(.163,-.753)],.334,.029,.004,s)
        box(chest,steel,(s*.287,-.737,-.182),(.26,.143,.139),.021)
    box(chest,white,(0,-.744,.321),(.28,.184,.113),.022)
    box(chest,body,(0,-.739,.381),(.204,.153,.072),.015)
    box(chest,accent,(0,-.743,.418),(.117,.056,.018),.006)
    shoulders=group('shoulders-'+theme)
    for side,s in sides:
        shoulder=group('at_arm'+side,shoulders,(s*.033,-.033,0))
        loft(shoulder,joint,[(-.17,.245,.26),(-.012,.25,.265),(.131,.176,.19)],16,.77)
        loft(shoulder,white,[(-.1,.284,.306),(.018,.292,.315),(.157,.239,.239),(.252,.144,.147),(.27,.063,.086)],18,.76)
        loft(shoulder,body,[(.151,.218,.26),(.226,.171,.194),(.279,.114,.119)],16,.78)
        box(shoulder,steel,(0,-.01,.291),(.219,.088,.042),.018)
        box(shoulder,light,(0,-.01,.318),(.157,.038,.018),.005)
        if theme=='flame':
            hexpanel(shoulder,joint,[(-.179,.063),(.057,.175),(.256,.094),(.31,-.127),(.221,-.182),(-.041,-.106)],.257,.38,.022,s)
            hexpanel(shoulder,white,[(-.174,.102),(-.037,.212),(.161,.177),(.282,.044),(.288,-.034),(.101,.018),(-.071,.059)],.32,.279,.023,s)
            hexpanel(shoulder,white,[(-.097,-.077),(.125,-.012),(.282,-.069),(.289,-.168),(.109,-.111),(-.041,-.161)],.297,.501,.019,s)
            hexpanel(shoulder,body,[(-.121,.162),(.045,.257),(.157,.224),(.242,.141),(.104,.163)],.269,.375,.016,s)
            for k in range(2):box(shoulder,steel,(s*(.133+.067*k),-.064,-.263),(.03,.084,.042),.005)
        if theme=='thunder':
            box(shoulder,body,(s*.037,-.021,0),(.61,.339,.676),.066)
            for k in range(3):
                box(shoulder,white,(-.17+k*.153,-.046,.348),(.062,.22,.025),.008)
        if theme=='ocean':
            hexpanel(shoulder,accent,[(.09,.161),(.387,.327),(.252,-.112),(.149,-.167)],.181,.347,.022,s)
    if theme=='flame':return
    core=group('core-'+theme)
    dock=group('at_spineCore',core,(0,.778,.49))
    ring(dock,body,.327,.25,.058,.126,6,.018)
    plate(dock,deep,circle(.251,32),.026,.087,.01)
    spin=group('coreRotor',dock)
    for i in range(10):
        a=i*tau/10
        if theme=='ocean':
            strand(spin,light,[(.045*cos(a),.045*sin(a),.049,.009),(.138*cos(a+.7),.138*sin(a+.7),.053,.023),
                               (.204*cos(a+1.3),.204*sin(a+1.3),.054,.008)],5)
        else:
            box(spin,body,(.173*cos(a),.173*sin(a),.053),(.048,.048,.042),.006)
    ring(spin,light if theme=='ocean' else body,.169,.117,.074,.033,24,.004)
    plate(spin,light,circle(.079,6),.083,.03,.009)
    for side,s in sides:
        lock=group('clamp'+side,dock,(s*.29,0,0))
        box(lock,silver,(0,0,.066),(.089,.128,.069),.011)
        box(lock,body,(0,0,.096),(.037,.079,.029),.006)

def glove(p,side,s,heavy=False):
    hand=group('at_hand'+side,p)
    box(hand,joint,(0,-.102,.005),(.286,.267,.225),.052)
    box(hand,body,(0,-.125,.096),(.297,.235,.12),.032)
    box(hand,white,(0,-.117,.149),(.263,.127,.058),.019)
    box(hand,light,(0,-.119,.187),(.148,.029,.023),.005)
    for sign in [-1,1]:
        rod(hand,accent,(sign*.084,-.184,-.124),(0,-.124,-.124),.017,7)
        rod(hand,body,(sign*.084,-.137,-.124),(0,-.077,-.124),.017,7)
    if heavy:
        box(hand,body,(0,-.071,.04),(.407,.316,.344),.059)
        box(hand,steel,(0,-.047,.211),(.314,.169,.061),.026)
        for k in range(3):box(hand,gold,((k-1)*.086,-.055,.258),(.05,.09,.037),.006)
    for i in range(5):
        thumb=i==4
        size=1.47 if heavy else 1.105
        x=(-.115+.075*i)*size if not thumb else -.153*size
        finger=group('finger'+side+str(i),hand,(s*x,-.243 if not thumb else -.107,.049))
        first=.114 if not thumb else .135
        second=.101+(.011 if i in (1,2) else -.006)
        box(finger,joint,(0,-first*.5,0),(.075*size,first+.018,.109),.014)
        box(finger,white if not heavy else body,(0,-first*.5,.056),(.066*size,first*.88,.074),.012)
        tip=group('knuckle'+side+str(i),finger,(0,-first,0))
        box(tip,black,(0,-second*.5,0),(.07*size,second+.03,.101),.013)
        box(tip,body,(0,-second*.38,.049),(.059*size,second*.65,.053),.009)
    return hand

def arms(theme):
    if theme=='ocean':p=group('unit')
    for side,s in sides:
        if theme=='flame':
            upper=group('at_arm'+side,group('upper'+side),(s*.06,0,0))
            loft(upper,white,[(-.363,.227,.242,s*.083),(-.283,.231,.246,s*.066),
                 (-.147,.213,.251,s*.038)],16,.78)
            loft(upper,body,[(-.561,.155,.173,s*.121),(-.509,.197,.206,s*.108),(-.327,.215,.227,s*.079)],18,.75)
            loft(upper,joint,[(-.616,.16,.18,s*.136),(-.544,.18,.192,s*.11)],16)
            loft(upper,joint,[(-.393,.221,.237,s*.085),(-.358,.224,.238,s*.083)],18,.77)
            box(upper,steel,(s*.071,-.311,.203),(.144,.232,.081),.023)
            box(upper,light,(s*.071,-.324,.256),(.056,.146,.026),.009)
            fore=group('at_fore'+side,group('piston'+side))
            joint_cap(fore,s,s*.143,0,0,.186)
            rod(fore,steel,(0,-.008,.114),(0,-.008,.191),.135,16)
            rod(fore,body,(0,-.008,.185),(0,-.008,.197),.091,16)
            rod(fore,joint,(0,-.008,.193),(0,-.008,.214),.064,12)
            loft(fore,joint,[(-.62,.143,.182,s*.134),(-.23,.194,.212,s*.043),(-.12,.193,.213,s*.028)],14)
            loft(fore,white,[(-.204,.224,.234,s*.049),(-.101,.192,.226,s*.023)],16,.69)
            for k in [-1,1]:
                x=k*.081
                rod(fore,silver,(x+s*.038,-.181,.214),(x+s*.145,-.572,.175),.039,12)
                sleeve=group('sleeve'+side+('A' if k==1 else 'B'),fore)
                rod(sleeve,steel,(x+s*.038,-.187,.213),(x+s*.087,-.367,.202),.055,12)
                rod(sleeve,joint,(x+s*.079,-.328,.204),(x+s*.089,-.359,.201),.06,12)
            hexpanel(fore,body,[(.193,-.183),(.281,-.236),(.319,-.497),(.251,-.572),
                                (.222,-.459),(.166,-.298)],.198,.343,.034,s)
            hexpanel(fore,body,[(-.152,-.155),(-.072,-.224),(.015,-.483),(-.003,-.572),(-.061,-.521),(-.139,-.281)],.195,.323,.018,s)
            for j in range(3):
                box(fore,joint,(s*(.242+j*.016),-.25-j*.052,.211),(.069,.023,.027),.004)
            box(fore,white,(s*.111,-.346,-.184),(.229,.319,.082),.024)
            box(fore,steel,(s*.123,-.404,-.227),(.104,.091,.023),.005)
            hexpanel(fore,light,[(.238,-.328),(.266,-.333),(.283,-.46),(.254,-.453)],.205,.04,.004,s)
            loft(fore,body,[(-.684,.171,.185,s*.154),(-.528,.196,.204,s*.117)],16,.68)
            box(fore,steel,(s*.142,-.6,.209),(.22,.122,.076),.019)
            box(fore,white,(s*.142,-.6,.254),(.143,.078,.025),.008)
            glove(group('glove'+side),side,s)
        elif theme=='ocean':
            glove(p,side,s)
            fore=group('at_fore'+side,p)
            loft(fore,body,[(-.679,.181,.216,s*.14),(-.348,.206,.212,s*.07),(-.166,.181,.204,s*.04)],16)
            rod(fore,white,(s*.209,-.163,0),(s*.299,-.638,.057),.111,16)
            rod(fore,light,(s*.297,-.602,.056),(s*.316,-.692,.067),.086,14)
            for j in range(3):box(fore,light,(s*(.06+.017*j),-.341-j*.067,.217),(.194,.034,.023),.005)
        else:
            wrist=group('at_fore'+side,group('wrist'+side))
            loft(wrist,white,[(-.71,.233,.254,s*.164),(-.279,.234,.27,s*.069)],12,.64)
            for y in [-.657,-.313]:
                loft(wrist,body,[(y-.053,.252,.282,-s*y*.2),(y+.046,.252,.282,-s*y*.2)],12,.61)
            drive=group('at_fore'+side+'Gear',group('drive'+side),(s*.113,-.477,.277))
            gear=group('transmission'+side,drive)
            ring(gear,gold,.128,.066,.066,.071,18,.006)
            plate(gear,joint,circle(.054,6),.07,.123,.004)
            for i in range(8):box(gear,body,(.138*cos(pi*i/4),.138*sin(pi*i/4),.026),(.051,.051,.054),.006)
            glove(group('fist'+side),side,s,True)

def turbine(parent,side,s,prefix,r=.178):
    ring(parent,joint,r,r*.82,.032,.096,24,.01)
    ring(parent,light,r*.83,r*.76,.046,.04,24)
    plate(parent,deep,circle(r*.76,24),.027,.049,.003)
    fan=group(prefix+side,parent)
    for i in range(8):
        a=tau*i/8
        pts=[(r*scale*cos(a+angle),r*scale*sin(a+angle)) for scale,angle in
             [(.14,.1),(.73,.54),(.71,.8),(.23,.56)]]
        plate(fan,silver,pts,.054,.018)
    plate(fan,steel,circle(r*.225,12),.066,.04,.007)

def legs(theme):
    p=group('unit')
    for side,s in sides:
        thigh=group('at_thigh'+side,p)
        loft(thigh,joint,[(-.642,.238,.264,s*.078),(-.517,.245,.262,s*.064)],16)
        hexpanel(thigh,steel,[(-.041,-.506),(.197,-.277),(.33,-.401),(.329,-.738),
                        (.164,-.91),(.034,-.788)],.244,.3,.016,s)
        hexpanel(thigh,body,[(.057,-.628),(.316,-.563),(.32,-.847),(.167,-.972),(.09,-.884)],.26,.226,.018,s)
        hexpanel(thigh,white,[(-.056,-.479),(.159,-.279),(.305,-.369),(.359,-.659),
                        (.133,-.814),(-.019,-.646)],.298,.203,.025,s)
        hexpanel(thigh,steel,[(.041,-.515),(.281,-.467),(.282,-.558),(.053,-.603)],.306,.021,.005,s)
        hexpanel(thigh,light,[(.065,-.539),(.265,-.499),(.267,-.539),(.076,-.578)],.312,.025,.004,s)
        box(thigh,white,(s*.231,-.54,-.121),(.151,.312,.218),.033)
        loft(thigh,white,[(-1.106,.199,.22,s*.133),(-1.018,.201,.228,s*.121)],18,.81)
        shin=group('at_shin'+side,p)
        joint_cap(shin,s,s*.151,-.019,0,.183)
        loft(shin,joint,[(-.21,.181,.218),(-.07,.193,.22),(.033,.206,.223)],14,.74)
        loft(shin,white,[(-.347,.193,.221,s*.014),(-.261,.228,.251,s*.012),(-.159,.214,.221)],16,.75)
        loft(shin,steel,[(-1.122,.172,.176,s*.058),(-.927,.16,.185,s*.049)],16,.85)
        loft(shin,white,[(-1.063,.179,.191,s*.063),(-.986,.181,.19,s*.047)],16)
        box(shin,steel,(s*.046,-.456,-.224),(.182,.396,.106),.038)
        box(shin,body,(s*.049,-.503,-.288),(.142,.189,.057),.021)
        box(shin,light,(s*.049,-.528,-.321),(.101,.026,.023),.006)
        loft(shin,deep,[(-1.122,.146,.173,s*.057),(-.644,.197,.226,s*.046),
                  (-.397,.221,.238,s*.017),(-.278,.177,.206,s*.01)],16)
        if theme=='ocean':
            fin=group('fin'+side,shin,(s*.176,-.426,-.1))
            hexpanel(fin,body,[(0,.031),(.346,-.566),(.178,-.493),(.022,-.571)],.132,.151,.018,s)
            hexpanel(fin,light,[(.063,-.138),(.242,-.44),(.129,-.385)],.145,.028,.006,s)
        if theme=='thunder':
            for x in [-.129,.129]:
                rod(shin,silver,(x,-.141,.159),(x+s*.049,-.928,.113),.052,12)
                rod(shin,body,(x+s*.023,-.596,.129),(x+s*.065,-1.128,.09),.08,12)
        else:
            hexpanel(shin,accent,[(-.027,-.48),(.091,-.245),(.248,-.289),(.32,-.673),
                                (.15,-.991),(.048,-.903)],.269,.442,.027,s)
            hexpanel(shin,body,[(-.041,-.458),(.113,-.258),(.268,-.325),(.283,-.692),
                                (.117,-.989),(.063,-.868)],.287,.455,.024,s)
            box(shin,light,(s*.104,-.849,.286),(.115,.03,.027),.006)
            hexpanel(shin,white,[(-.069,-.726),(.081,-.724),(.104,-1.066),(-.057,-1.086)],.196,.084,.013,s)
            for j in range(3):box(shin,joint,(s*.134,-.66-j*.053,.29),(.104,.036,.024),.007)
        if theme=='flame':
            outer=group('shinFanMount'+side,shin,(s*.294,-.508,.259))
            outer.rotation_euler.z=s*.81
            ring(outer,white,.198,.153,.011,.088,24,.011)
            turbine(outer,side,s,'calfRotor',.17)
        hexpanel(shin,steel,[(-.234,.086),(-.144,.237),(.111,.235),(.229,.043),
                             (.122,-.257),(-.135,-.244)],.278,.296,.021,s)
        hexpanel(shin,white,[(-.226,.027),(-.156,.176),(.155,.159),(.217,.006),
                             (.111,-.211),(-.117,-.207)],.334,.122,.028,s)
        hexpanel(shin,white,[(-.201,.146),(-.13,.248),(.128,.23),(.192,.125),
                             (.131,.112),(-.124,.128)],.301,.136,.014,s)
        hexpanel(shin,white,[(-.151,-.139),(.142,-.146),(.144,-.211),(.044,-.299),(-.081,-.284)],.306,.112,.018,s)
        hexpanel(shin,steel,[(-.16,.042),(.155,.017),(.142,-.052),(-.145,-.037)],.346,.03,.009,s)
        hexpanel(shin,light,[(-.144,.026),(.137,.006),(.129,-.035),(-.132,-.024)],.353,.025,.006,s)

def boots(theme):
    p=group('unit')
    for side,s in sides:
        foot=group('at_foot'+side,p)
        loft(foot,joint,[(-.292,.212,.423,0,.121),(-.244,.224,.396,0,.117),
                    (-.15,.239,.417,0,.112),(.112,.195,.24,0,-.04)],16,.63)
        loft(foot,body,[(-.262,.245,.455,0,.116),(-.196,.267,.453,0,.112),
                  (-.118,.232,.407,0,.105)],20,.63)
        loft(foot,white,[(-.173,.269,.444,0,.113),(-.064,.254,.427,0,.109),
                        (.035,.201,.306,0,.071),(.065,.197,.246,0,.032)],20,.7)
        joint_cap(foot,s,s*.189,.02,0,.154,steel)
        loft(foot,joint,[(.058,.219,.27,0,.031),(.154,.208,.231,0,-.014)],16,.79)
        loft(foot,white,[(.144,.219,.235,0,-.012),(.209,.217,.227,0,-.018)],16,.83)
        box(foot,white,(0,.047,-.219),(.301,.207,.146),.023)
        box(foot,steel,(0,-.076,-.277),(.266,.14,.118),.017)
        box(foot,body,(0,-.109,-.338),(.227,.101,.064),.009)
        hexpanel(foot,steel,[(.169,.091),(.266,-.024),(.246,-.182),(.181,-.145)],.329,.443,.019,s)
        hexpanel(foot,white,[(.088,-.056),(.223,-.051),(.259,-.196),(.131,-.167)],.527,.32,.019,s)
        box(foot,joint,(0,-.261,.557),(.307,.052,.059),.012)
        for k in range(5):
            box(foot,body,(s*.211,-.273,-.17+.14*k),(.064,.067,.109),.011)
        box(foot,body,(0,-.142,.521),(.306,.159,.094),.024)
        box(foot,joint,(0,-.184,.566),(.228,.049,.029),.008)
        for j in range(3):
            box(foot,steel,(0,.071-j*.051,.269+j*.068),(.231,.049,.131),.012)
            box(foot,light,(0,.094-j*.051,.294+j*.069),(.132,.023,.088),.009)
        if theme=='flame':
            for key,z in [('front',.319),('heel',-.096)]:
                pod=group(key+side,foot,(0,-.258,z))
                pod.rotation_euler.x=-pi/2
                turbine(pod,side,s,key+'Rotor',.149)
                for k in (-1,1):
                    box(foot,accent,(k*.165,-.28,z),(.059,.066,.174),.009)
        if theme=='ocean':
            hexpanel(foot,accent,[(-.157,-.115),(.177,-.115),(.281,-.255),(-.263,-.255)],.751,.281,.024,s)
        if theme=='thunder':
            plateArm=group('brace'+side,foot,(s*.185,-.17,-.043))
            box(plateArm,body,(s*.052,0,0),(.164,.247,.432),.029)
            box(plateArm,joint,(s*.09,-.081,0),(.223,.131,.488),.018)

def pack(theme):
    p=group('mount' if theme!='thunder' else 'unit')
    p=group('at_spine',p,(0,.769,-.422))
    box(p,joint,(0,0,0),(.719,.789,.201),.075)
    box(p,white,(0,0,-.069),(.469,.879,.153),.038)
    if theme=='flame':
        center=group('at_spineControl',group('control'),(0,.77,-.597))
        box(center,body,(0,0,0),(.345,1.07,.236),.044)
        box(center,joint,(0,.096,-.115),(.238,.622,.104),.023)
        for j in range(4):
            box(center,light,(0,.296-j*.119,-.179),(.151,.054,.054),.008)
        for side,s in sides:
            slide=group('at_spineRail'+side,group('rail'+side),(s*.093,.765,-.593))
            for y in [-.175,.175]:
                box(slide,steel,(s*.241,y,0),(.513,.106,.107),.014)
                box(slide,silver,(s*.16,y,0),(.242,.126,.146),.016)
            port=group('at_spineJet'+side,group('jet'+side),(s*.429,.803,-.631))
            loft(port,joint,[(-.451,.214,.229),(.426,.211,.219),(.525,.152,.153)],20)
            loft(port,body,[(-.328,.201,.221),(-.257,.246,.246),(.201,.264,.264)],20,.82)
            loft(port,white,[(.211,.27,.259),(.384,.253,.246),(.484,.182,.213)],20,.84)
            for h in (-.341,.186):
                loft(port,steel,[(h,.253,.263),(h+.039,.268,.261)],18,.84)
            loft(port,body,[(.436,.224,.221),(.478,.211,.207),(.498,.179,.182)],20,.85)
            for sideX in (-.131,.131):
                box(port,white,(sideX,-.317,0),(.211,.082,.419),.018)
            box(port,steel,(0,.021,.252),(.148,.232,.033),.009)
            box(port,light,(0,.035,.274),(.084,.162,.02),.005)
            box(port,joint,(0,.418,-.209),(.208,.047,.059),.009)
            box(port,deep,(0,.05,-.263),(.128,.501,.032),.011)
            box(port,light,(0,.051,-.283),(.068,.428,.021),.007)
            for i in range(3):box(port,steel,(s*.204,-.072-i*.043,-.118),(.094,.018,.107),.005)
            joint_cap(port,s,s*.171,.111,.012,.16)
            nozzle=group('nozzle'+side,port,(0,-.385,0))
            loft(nozzle,steel,[(-.221,.204,.204),(-.071,.163,.163),(.027,.197,.197)],20)
            rod(nozzle,joint,(0,-.138,0),(0,-.178,0),.203,20)
            rod(nozzle,light,(0,-.213,0),(0,-.233,0),.177,20)
            rod(nozzle,deep,(0,-.235,0),(0,-.24,0),.117,20)
    elif theme=='ocean':
        ring(p,body,.46,.34,-.1,.222,32,.017)
        fan=group('at_spineFan',group('impeller'),(0,.771,-.703))
        # The exhaust and service view face away from the wearer.
        fan.rotation_euler.z=pi
        turbine(fan,'',1,'impellerRotor',.356)
        cage=group('at_spineGuard',group('guard'),(0,.77,-.76))
        ring(cage,white,.462,.389,.041,.145,32,.027)
        for i in range(6):
            a=tau*i/6
            rod(cage,steel,(0,0,-.084),(.409*cos(a),.409*sin(a),-.059),.02,8)
        plate(cage,light,circle(.106,16),0,.132,.006)
    else:
        box(p,body,(0,0,-.208),(.384,.773,.258),.038)
        for side,s in sides:
            joint1=group('aux'+side,p,(s*.282,.161,-.159))
            rod(joint1,body,(0,0,0),(s*.3,.693,0),.115,10)
            joint_cap(joint1,s,s*.25,.695,0,.15)
            joint2=group('auxFore'+side,joint1,(s*.3,.69,0))
            rod(joint2,steel,(0,0,0),(s*.113,.468,.194),.089,8)
            for k in [-1,1]:
                strand(joint2,body,[(s*.113,.447,.188,.065),(s*.113+k*.156,.588,.212,.054),
                                         (s*.113+k*.124,.749,.301,.022)],6,2)

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for theme in ['flame','ocean','thunder']:
        for build in [helmet,chest,arms,legs,boots,pack]:
            file=theme+'/'+build.__name__
            if args and file not in args:continue
            reset()
            finish(theme)
            build(theme)
            export('equipment/'+file)
