"""Build the five removable layers, moving turbine and two side catches."""
from pathlib import Path
from math import sin, cos, tau
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import (reset, material, group, mesh, plate, box, ring, circle, bridge,
                      export, render, ROOT)

reset()
navy = material('graphite', '172C46', .68, .3)
silver = material('satinTitanium', 'BCCFE0', .74, .25)
steel = material('gunmetal', '4A627B', .72, .27)
ivory = material('ivory', 'FFFAEE', .33, .23)
orange = material('enamel', 'FF7210', .32, .23)
copper = material('copper', 'CA4105', .5, .3)
gold = material('contact', 'FFB021', .58, .25)
aqua = material('energy', '05CBFA', .2, .2, .5)
white = material('lightning', '92FCFF', .1, .2, 1.6)
glass = material('glass', '9FE5FF', 0, .08, 0, .085)

base = group('coreBase')
plate(base, navy, circle(1.7,6), -.24, .4, .065)
ring(base, steel, 1.69, 1.48, -.16, .16, 6, .038)
plate(base, steel, circle(1.24), -.19, .09, .02)
for radius in (1.15,.97,.77,.56,.35):
    ring(base, aqua, radius, radius-.09, -.155, .05, 32)
for side in (-1,1):
    for i in range(-2,3):
        box(base,gold,(i*.16,side*1.33,-.15),(.095,.14,.08),.015)

gear = group('coreGear')
ring(gear, steel, 1.24, 1.035, .08, .21, 64, .018)
ring(gear, silver, 1.14, 1.081, .115, .065, 64, .012)
ring(gear, aqua, 1.075, 1.05, .114, .064)
def stripe(parent, mat, a, r1, r2, half, z, depth, bevel=0):
    plate(parent, mat, [(r*cos(a+ang), r*sin(a+ang)) for r,ang in
                        [(r1,-half),(r2,-half),(r2,half),(r1,half)]], z, depth, bevel)
for i in range(40):
    stripe(gear,silver,i*tau/40,1.18,1.303,.044,.109,.17)

rotor = group('coreRotor')
plate(rotor, navy, circle(.32,32), .088, .22, .026)
ring(rotor,silver,.294,.217,.13,.09,32,.014)
plate(rotor,gold,circle(.196,12),.146,.12,.02)
for k in range(12):
    # Each vane twists about its radial axis, leaving gaps for the coils.
    verts = []
    for row in range(9):
        t = row/8
        r = .245 + t*.77
        a = k*tau/12 + .5*t*t - .09*t
        for offset,z in [(-.18,.095-.116*t),(.17,.045+.09*t),
                         (.17,-.045+.09*t),(-.18,.005-.116*t)]:
            verts.append((r*cos(a+offset), r*sin(a+offset), z))
    faces = [(0,1,2,3),(32,33,34,35)] + sum([bridge(4,i*4) for i in range(8)], [])
    mesh(rotor,silver,verts,faces,.015)

window = group('coreWindow')
plate(window, glass, circle(1.145), .18,.033)
ring(window,navy,1.205,1.127,.207,.09,48,.015)
ring(window,silver,1.153,1.126,.212,.06,48,.006)
bolt = [(.12,.69),(.36,.69),(.07,.145),(.425,.145),
        (-.255,-.7),(-.07,-.087),(-.415,-.087)]
for scale,z,mat in [(1.07,.24,navy),(.94,.285,aqua),(.71,.314,white)]:
    plate(window, mat, [(x*scale,y*scale) for x,y in bolt],z,.061,.016)

frame = group('coreFrame')
ring(frame,steel,1.803,1.31,.16,.394,6,.052)
ring(frame,copper,1.781,1.371,.256,.218,6,.031)
ring(frame,orange,1.76,1.4,.317,.148,6,.047)
ring(frame,navy,1.41,1.324,.262,.085,6,.012)
ring(frame,silver,1.358,1.315,.275,.056,6,.01)
for i in range(6):
    a = (i+.5)*tau/6
    stripe(frame,navy,a,1.235,1.51,.012,.319,.08)
    if i in (1,4):
        stripe(frame,steel,a,1.331,1.527,.145,.338,.1,.02)
        stripe(frame,aqua,a,1.378,1.442,.097,.346,.06,.008)
for s in (-1,1):
    clip = group('clampL' if s < 0 else 'clampR',frame,(s*1.516,0,0))
    box(clip,steel,(0,0,.201),(.403,.68,.35),.07)
    outline = [(s*x,y) for x,y in [(-.33,.142),(-.18,.15),(-.132,.306),
                                   (.211,.306),(.277,.231),(.277,-.231),(.211,-.306),
                                   (-.132,-.306),(-.18,-.15),(-.33,-.142)]]
    plate(clip,ivory,outline,.493,.263,.038)
    box(clip,navy,(s*.083,0,.49),(.167,.403,.046),.019)
    box(clip,orange,(s*.083,0,.517),(.09,.311,.044),.018)
export('equipment/flame/lightning')
if '--render' in sys.argv:
    render(ROOT/'.local/verification/blender.png', (2.1,1.3,7),(0,0,0),4.45)
