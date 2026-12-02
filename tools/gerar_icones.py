"""Gera os ícones do PWA (duas cartas, com o 4 de paus na frente).

Não faz parte do app: só precisa rodar de novo se quiser mudar o ícone.

Uso:
    pip install pillow
    python tools/gerar_icones.py
"""
import os

from PIL import Image, ImageDraw, ImageFont

FUNDO = (8, 10, 9, 255)        # --fundo do design system
AMBAR = (242, 182, 50, 255)    # --nos (dupla 1)
BRANCO = (248, 250, 252, 255)
PRETO = (15, 23, 42, 255)
SAIDA = os.path.join(os.path.dirname(__file__), "..", "assets", "icons")
GRANDE = 1024  # desenha grande e reduz, para bordas suaves


def fonte(nomes, tamanho):
    for nome in nomes:
        try:
            return ImageFont.truetype(nome, tamanho)
        except OSError:
            pass
    return ImageFont.load_default()


def carta(s, escala, cor, borda, angulo, desloc, frente):
    """Desenha uma carta numa camada transparente e gira em volta do centro."""
    camada = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(camada)
    w, h = 0.40 * s * escala, 0.56 * s * escala
    x0, y0 = (s - w) / 2, (s - h) / 2
    d.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius=0.05 * s * escala,
                        fill=cor, outline=borda, width=max(2, int(0.012 * s * escala)))
    if frente:
        paus = fonte(["seguisym.ttf", "C:/Windows/Fonts/seguisym.ttf", "DejaVuSans.ttf"], int(0.30 * s * escala))
        d.text((s / 2, s / 2 + 0.02 * s * escala), "\u2663", font=paus, fill=PRETO, anchor="mm")
        quatro = fonte(["segoeuib.ttf", "C:/Windows/Fonts/segoeuib.ttf", "DejaVuSans-Bold.ttf"], int(0.11 * s * escala))
        d.text((x0 + 0.045 * s * escala, y0 + 0.02 * s * escala), "4", font=quatro, fill=PRETO, anchor="lt")
    else:
        # verso da carta: moldura interna
        m = 0.04 * s * escala
        d.rounded_rectangle([x0 + m, y0 + m, x0 + w - m, y0 + h - m], radius=0.03 * s * escala,
                            outline=(146, 64, 14, 255), width=max(2, int(0.01 * s * escala)))
    dx, dy = desloc[0] * s * escala, desloc[1] * s * escala
    return camada.rotate(angulo, resample=Image.BICUBIC, center=(s / 2, s / 2), translate=(dx, dy))


def icone(tamanho, escala, forma):
    """forma: 'arredondado' (quadrado de cantos redondos), 'quadrado' (fundo até a
    borda), 'circulo' ou 'transparente' (só as cartas, para o ícone adaptável)."""
    if forma is True:   # compatibilidade com a assinatura antiga
        forma = "arredondado"
    elif forma is False:
        forma = "quadrado"
    s = GRANDE
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if forma == "arredondado":
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(0.22 * s), fill=FUNDO)
    elif forma == "quadrado":
        d.rectangle([0, 0, s, s], fill=FUNDO)  # "maskable"/iOS: fundo até a borda
    elif forma == "circulo":
        d.ellipse([0, 0, s - 1, s - 1], fill=FUNDO)
    img.alpha_composite(carta(s, escala, AMBAR, (180, 83, 9, 255), 14, (-0.09, 0.0), False))
    img.alpha_composite(carta(s, escala, BRANCO, (203, 213, 225, 255), -9, (0.09, 0.01), True))
    return img.resize((tamanho, tamanho), Image.LANCZOS)


def salvar(img, nome, opaco=False, pasta=SAIDA):
    os.makedirs(pasta, exist_ok=True)
    if opaco:
        img = img.convert("RGB")
    img.save(os.path.join(pasta, nome), optimize=True)
    print(os.path.relpath(os.path.join(pasta, nome), os.path.join(os.path.dirname(__file__), "..")))


# ---------- App Android (Capacitor) ----------
RES = os.path.join(os.path.dirname(__file__), "..", "android", "app", "src", "main", "res")
DENSIDADES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}


def abertura(largura, altura):
    """Tela de abertura do Android antigo (antes do 12): fundo escuro e o ícone no centro."""
    img = Image.new("RGB", (largura, altura), FUNDO[:3])
    lado = int(min(largura, altura) * 0.42)
    marca = icone(lado, 1.0, "transparente")
    img.paste(marca, ((largura - lado) // 2, (altura - lado) // 2), marca)
    return img


def android():
    if not os.path.isdir(RES):
        print("(sem pasta android/: pulei os ícones do app Android)")
        return
    for nome, fator in DENSIDADES.items():
        pasta = os.path.join(RES, f"mipmap-{nome}")
        legado = round(48 * fator)
        salvar(icone(legado, 1.0, "arredondado"), "ic_launcher.png", pasta=pasta)
        salvar(icone(legado, 0.86, "circulo"), "ic_launcher_round.png", pasta=pasta)
        # Ícone adaptável (Android 8+): camada da frente com 108dp; só o círculo
        # central de 66dp aparece com certeza, por isso as cartas ficam menores.
        salvar(icone(round(108 * fator), 0.62, "transparente"), "ic_launcher_foreground.png", pasta=pasta)
    # Abertura: substitui a imagem padrão do Capacitor, mantendo os tamanhos.
    for arquivo in sorted(__import__("glob").glob(os.path.join(RES, "drawable*", "splash.png"))):
        with Image.open(arquivo) as atual:
            largura, altura = atual.size
        salvar(abertura(largura, altura), "splash.png", opaco=True, pasta=os.path.dirname(arquivo))


if __name__ == "__main__":
    for t in (192, 512):
        salvar(icone(t, 1.0, "arredondado"), f"icon-{t}.png")
        # Maskable: o conteúdo precisa caber no círculo central de 80% (zona segura)
        salvar(icone(t, 0.78, "quadrado"), f"icon-maskable-{t}.png", opaco=True)
    salvar(icone(180, 0.9, "quadrado"), "apple-touch-icon.png", opaco=True)  # iOS arredonda sozinho
    salvar(icone(32, 1.0, "arredondado"), "favicon-32.png")
    # Google Play: 512x512 com fundo até a borda (a loja arredonda os cantos)
    salvar(icone(512, 0.9, "quadrado"), "icone-play-512.png", opaco=True,
           pasta=os.path.join(os.path.dirname(__file__), "..", "loja"))
    android()
