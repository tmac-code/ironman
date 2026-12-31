"""Double knots and a mint star clip, removable when wearing a helmet."""
from math import pi, sin, cos
from geometry import material, group, strand, plate, ball, ring


def style(crown, hair, sheen, streak):
    accessory = group('hairAccessory', crown)
    coral = material('ribbon', 'F94C5C', .05, .38)
    mint = material('clip', '4EF6D8', .22, .29)
    gold = material('pin', 'FFBD27', .42, .35)
    for s in (-1, 1):
        # Rounded cap over the ears, with tapering locks.
        for i in range(6):
            a = .74 + .36 * i
            strand(crown, hair if i%2 else sheen, [
                (.11*s, .362, -.04, .1), (.354*s, .28, .32*cos(a), .112),
                (.422*s, .035, .375*cos(a), .08), (.429*s, -.21, .39*cos(a), .046),
                (.388*s, -.32-.025*i, .42*cos(a)-.021, .002)], 8, 3)
        p = (.474*s, .325, -.135)
        ball(accessory, hair, p, (.226, .247, .235), 20, 14)
        for i in range(5):
            a = (i-2)*.069
            strand(accessory, sheen if i%2 else hair, [
                (.389*s, .142, -.18+a, .048),
                ((.58+.022*i)*s, .216, -.16+a, .062),
                ((.669-.007*i)*s, .389, -.134+a, .059),
                (.534*s, .534-.9*a*a, -.118+a, .046),
                (.326*s, .416, -.103+a, .001)], 8, 3)
        strand(accessory, coral, [(.32*s,.45,-.08,.034),(.413*s,.352,.057,.039),
                                   (.492*s,.242,.061,.04),(.536*s,.143,-.062,.033)], 9, 3)
        ring(accessory, gold, .083,.065,.118,.061,20,.004,(.508*s,.241))
        ball(accessory, mint, (.508*s,.241,.085),(.061,.062,.051),14,9)
    # A side-swept fringe with fine highlights.
    for i in range(10):
        x = (i - 5)*.073
        z = .454-.89*x*x
        h = .082+.8*x*x
        s = 1 if i>=3 else -1
        lock = [(-.14,.427,.177,.085),(-.142+x*.51,.387,.312-.22*x*x,.091),
                (x-.038*s,.222+.21*x*x,z-.028,.068),
                (x,.038+h*.44+.042*sin(i),z+.019,.032),
                (x+.041*s,.59*h-.049+.031*sin(i),z+.022,.001)]
        strand(crown,hair if i%3 else sheen,lock,10,3,.69)
        strand(crown,streak,[(a,b,c+.676*r,max(.0002,r*.055)) for a,b,c,r in lock],5,2)
    star = [( .294+r*cos(i*pi/5+pi/2),.194+r*sin(i*pi/5+pi/2))
            for i in range(10) for r in [ .092 if i%2==0 else .05]]
    plate(accessory,gold,star,.453,.047,.004)
    ball(accessory,mint,(.294,.194,.459),(.032,.032,.012),12,7)
