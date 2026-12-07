"""Build fixed-position, individually combinable outfit images from approved prototypes.
Requires Pillow. Black marker base is unchanged outside the accessory layers.
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter
root=Path(__file__).parent
base=Image.open(root/'stickrat-base.png').convert('RGBA')
# Accessory regions are disjoint; diff against the original keeps accessories as alpha layers.
items={
 'cap':(1,(300,110,610,310)), 'scarf':(1,(360,500,630,710)),
 'glasses':(2,(300,285,670,420)), 'bow':(2,(410,505,580,610)),
 'wizard':(3,(390,30,590,285)), 'magiccape':(3,(300,500,715,805)),
 'crown':(4,(390,90,580,275)), 'royalcape':(4,(220,500,785,810)),
 'beanie':(5,(380,110,610,285)), 'bag':(5,(395,500,680,805)),
}
layers={}
for name,(number,box) in items.items():
    image=Image.open(root/f'stickrat-combo-{number}.png').convert('RGBA')
    diff=ImageChops.difference(base.convert('RGB'),image.convert('RGB')).convert('L')
    # Compress minor model noise, then grow the mask slightly to include edge pixels.
    mask=diff.point(lambda x: 255 if x>24 else 0).filter(ImageFilter.MaxFilter(5))
    region=Image.new('L',base.size,0); region.paste(mask.crop(box),box)
    image.putalpha(region); image.save(root/'stickrat-layers'/f'{name}.png',optimize=True)
    layers[name]=image
for head in ['none','cap','glasses','wizard','crown','beanie']:
 for body in ['none','scarf','bow','magiccape','royalcape','bag']:
    out=base.copy()
    for name in [body,head]:
     if name != 'none': out=Image.alpha_composite(out,layers[name])
    out.convert('RGB').resize((768,768),Image.Resampling.LANCZOS).save(root/'stickrat-outfits'/f'{head}-{body}.jpg',quality=87,optimize=True)
