# Fabrique le logo et les icônes de l'app à partir de tools/logo-source.webp (yéti au balai).
from PIL import Image, ImageChops
src = Image.open('tools/logo-source.webp').convert('RGB')
bg = Image.new('RGB', src.size, src.getpixel((5, 5)))
diff = ImageChops.difference(src, bg).convert('L').point(lambda v: 255 if v > 28 else 0)
x0, y0, x1, y1 = diff.getbbox()
img = src.crop((x0, y0, x1, y1))
def square(im, size, pad):
    s = max(im.size); c = Image.new('RGB', (int(s * (1 + 2 * pad)),) * 2, (255, 255, 255))
    c.paste(im, ((c.width - im.width) // 2, (c.height - im.height) // 2))
    return c.resize((size, size), Image.LANCZOS)
square(img, 256, 0.04).save('icons/logo.png', optimize=True)
for name, size in [('icon-192.png', 192), ('icon-512.png', 512), ('apple-touch-icon.png', 180)]:
    square(img, size, 0.10).save(f'icons/{name}', optimize=True)
print('logo OK', img.size)
