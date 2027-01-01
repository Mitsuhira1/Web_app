# build_tiles.cjs の PNG を assets/tiles/ の WebP にする: python3 pack.py 入力フォルダ
import sys, glob, os
from PIL import Image
o = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../web/pc-firebase/assets/tiles/')
for f in glob.glob(sys.argv[1] + '/*.png'):
    Image.open(f).save(o + os.path.basename(f)[:-4] + '.webp', quality=86, method=6, alpha_quality=92)
