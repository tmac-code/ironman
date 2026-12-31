"""An original, hinged pair of folding ice wings, built as three independent parts."""
import sys
from pathlib import Path
from math import cos, sin, pi
sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import reset, material, group, box, plate, ring, rod, ball, loft, export, panel

reset()
armor = material('enamel','D3EAF7',.4,.27)
blue = material('cobalt','1761BD',.43,.24)
dark = material('carbon','162D53',.52,.31)
alloy = material('alloy','7089AD',.82,.24)
ice = material('crystal','52D1FC',.37,.18,.08)
edge = material('edge','AAFAFC',.17,.24,.22)
energy = material('energy','00DEFF',.24,.24,.85)
gold = material('gold','FFB12C',.5,.26)
base = group('at_spine',group('harness'),(0,.79,-.422))

def disc(parent,mat,x,y,z,r,depth):
    rod(parent,mat,(x,y,z),(x,y,z-depth),r,24)

plate(base,dark,[(-.461,.319),(-.247,.545),(.247,.545),(.461,.319),
                (.434,-.238),(.218,-.624),(-.218,-.624),(-.434,-.238)],.1,.38,.052)
plate(base,armor,[(-.355,.316),(-.216,.428),(.216,.428),(.355,.316),
                 (.279,-.228),(0,-.56),(-.279,-.228)],-.251,.14,.028)
plate(base,blue,[(-.153,.355),(.153,.355),(.212,-.168),(0,-.422),(-.212,-.168)],-.357,.077,.015)
disc(base,dark,0,.039,-.4,.266,.079)
ring(base,alloy,.257,.222,-.457,.056,32,.004,(0,.039))
ring(base,energy,.211,.197,-.457,.059,32,.002,(0,.039))
disc(base,blue,0,.039,-.47,.174,.037)
for i in range(6):
    a=i*pi/3
    x,y=cos(a),sin(a)
    rod(base,edge,(0,.039,-.52),(x*.151,.039+y*.151,-.52),.012,6)
    for s in (-1,1):
        rod(base,edge,(x*.078,.039+y*.078,-.52),
            (.114*x-.039*s*y,.039+.114*y+.039*s*x,-.52),.011,6)
disc(base,gold,0,.039,-.526,.044,.019)

for suffix,s in [('L',1),('R',-1)]:
    # Two rails touch the undersuit even when no chest plate is fitted.
    box(base,dark,(.126*s,.013,.14),(.109,.59,.16),.021)
    box(base,alloy,(.126*s,.072,.138),(.124,.202,.138),.013)
    box(base,alloy,(.365*s,.137,-.155),(.187,.55,.39),.037)
    box(base,gold,(.394*s,.148,-.27),(.165,.203,.18),.025)
    jet=group('nozzle'+suffix,base,(.288*s,-.353,-.196))
    loft(jet,dark,[(-.221,.119,.128),(-.1,.132,.141),(.13,.136,.151),(.203,.103,.108)],16)
    loft(jet,energy,[(-.237,.095,.102),(-.198,.103,.11)],16)
    loft(jet,alloy,[(-.193,.128,.143),(-.114,.144,.152)],16)
    mount=group('at_spineWing'+suffix,group('wing'+suffix),(.381*s,1.038,-.822))
    pivot=group('fold'+suffix,mount)
    def shell(mat,outline,z,depth,bevel=.01):
        plate(pivot,mat,[(s*x,y) for x,y in outline],z,depth,bevel)
    # The double-edged vanes remain legible from either side of the turntable.
    for j in range(3):
        x=.271*j
        y=1.405-.238*j
        shell(dark,[(.001+x*.55,-.081),(-.091+x,.39),(.123+x,y-.215),
                    (.333+x,y),(.313+x,.51),(.138+x*.55,-.17)],.059,.136,.018)
        shell(ice,[(.019+x,.418),(.191+x,y-.139),(.345+x,y+.015),
                   (.274+x,.49),(.094+x,.155)],.081,.176,.01)
        shell(edge,[(.24+x,.509),(.345+x,y+.015),(.313+x,.465),(.188+x,.252)],.09,.189,.004)
        for z in (.097,-.094):
            shell(blue,[(.036+x,.456),(.185+x,y-.129),(.171+x,.56),(.114+x,.343)],z,.013,.003)
            rod(pivot,energy,(s*(x+.138),.511,z-.008),(s*(x+.233),y-.18,z-.008),.011,6)
        shell(armor,[(.002+x*.51,-.143),(-.069+x,.27),(.118+x,.506),(.155+x,.393),
                     (.218+x,.442),(.242+x,.286),(.12+x*.51,-.199)],.122,.23,.021)
        shell(alloy,[(.051+x,.263),(.152+x,.37),(.148+x,.24),(.1+x,.157)],-.103,.028,.002)
    shell(blue,[(-.122,.053),(.041,.221),(.535,.303),(.793,.202),
                (.366,-.249),(.043,-.311)],.146,.294,.034)
    shell(armor,[(-.14,.056),(.006,.233),(.497,.318),(.617,.26),(.254,.175),
                 (.148,-.198),(.004,-.28)],.174,.352,.023)
    for z in (.165,-.146):
        rod(pivot,energy,(s*.255,.086,z),(s*.579,.169,z),.015,8)
        rod(pivot,gold,(s*.241,-.072,z),(s*.511,.014,z),.024,8)
    disc(pivot,alloy,0,0,.196,.179,.409)
    ring(pivot,dark,.153,.083,-.211,.034,12,.005)
    ring(pivot,gold,.139,.116,-.239,.012,12,.004)
    disc(pivot,energy,0,0,-.213,.078,.045)
export('equipment/frost/pack')
