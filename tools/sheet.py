"""Contact sheet: python3 tools/sheet.py out.jpg columns width a.png b.png ..."""
import sys
from PIL import Image
out, cols, w, *files = sys.argv[1:]
cols, w = int(cols), int(w)
ims = [Image.open(f).convert('RGB') for f in files]
h = round(w*ims[0].height/ims[0].width); rows = -(-len(ims)//cols)
s = Image.new('RGB', (cols*(w+6), rows*(h+6)), 'white')
for i, im in enumerate(ims): s.paste(im.resize((w, h), Image.LANCZOS), (i % cols*(w+6), i//cols*(h+6)))
s.save(out, quality=88)
