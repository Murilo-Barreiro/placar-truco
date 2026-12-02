"""Versões SINTÉTICAS dos efeitos sonoros (geradas por código, sem gravações).

O app hoje usa gravações reais do Freesound (veja CREDITS.md). Este script ficou só
como alternativa/referência e grava em tools/sinteticos/, para nunca sobrescrever os
sons do app. Os arquivos gerados são de autoria própria, dedicados ao domínio público (CC0).

Uso:
    pip install numpy lameenc
    python tools/gerar_sons.py

Saída: tools/sinteticos/espada.mp3, sirene.mp3, telefone.mp3 e trombone.mp3
(sem o lameenc instalado, grava .wav no lugar).
"""
import math
import os
import wave

import numpy as np

SR = 44100
rng = np.random.default_rng(7)  # semente fixa: o resultado é sempre o mesmo
SAIDA = os.path.join(os.path.dirname(__file__), "sinteticos")


def tempo(segundos):
    return np.arange(int(segundos * SR)) / SR


def passa_banda(x, freq, q):
    """Filtro passa-banda (biquad) com frequência central que pode variar no tempo."""
    freq = np.broadcast_to(freq, x.shape)
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for n in range(len(x)):
        w0 = 2 * math.pi * freq[n] / SR
        alfa = math.sin(w0) / (2 * q)
        a0 = 1 + alfa
        yn = (alfa * x[n] - alfa * x2 + 2 * math.cos(w0) * y1 - (1 - alfa) * y2) / a0
        x2, x1 = x1, x[n]
        y2, y1 = y1, yn
        y[n] = yn
    return y


def passa_baixa(x, corte):
    a = math.exp(-2 * math.pi * corte / SR)
    y = np.zeros_like(x)
    ant = 0.0
    for n in range(len(x)):
        ant = (1 - a) * x[n] + a * ant
        y[n] = ant
    return y


def finalizar(x, pico=0.89, fade_in=0.004, fade_out=0.06):
    x = x / np.max(np.abs(x)) * pico
    n_in, n_out = int(fade_in * SR), int(fade_out * SR)
    x[:n_in] *= np.linspace(0, 1, n_in)
    x[-n_out:] *= np.linspace(1, 0, n_out)
    return x


def espada():
    """'Shing' metálico: um sopro de ar, um raspão e o metal ressoando."""
    t = tempo(1.3)
    som = np.zeros_like(t)

    # Sopro (0 a 0,22 s): ruído com filtro que sobe de 800 Hz a 5 kHz
    n = int(0.22 * SR)
    ts = t[:n] / 0.22
    sopro = passa_banda(rng.standard_normal(n), 800 + 4200 * ts**1.5, 1.4)
    som[:n] += 0.6 * sopro * np.sin(math.pi * ts) ** 2

    # Raspão (a partir de 0,15 s): ruído agudo que some rápido
    ini = int(0.15 * SR)
    n = int(0.35 * SR)
    tr = t[:n]
    raspao = passa_banda(rng.standard_normal(n), 6500, 2.5)
    som[ini:ini + n] += 0.35 * raspao * np.exp(-tr / 0.07) * np.minimum(1, tr / 0.003)

    # Metal ressoando (a partir de 0,16 s): parciais inarmônicos, cada um com
    # um "gêmeo" levemente desafinado para dar o brilho trêmulo da lâmina
    ini = int(0.16 * SR)
    tm = t[: len(t) - ini]
    ataque = np.minimum(1, tm / 0.003)
    parciais = [(1320, 1.0, 0.60), (2265, 0.7, 0.50), (3480, 0.55, 0.38),
                (4935, 0.4, 0.28), (6820, 0.3, 0.20), (8710, 0.2, 0.13)]
    for freq, amp, tau in parciais:
        onda = np.sin(2 * math.pi * freq * tm) + 0.6 * np.sin(2 * math.pi * (freq + 4.5) * tm + 1.0)
        som[ini:] += 0.35 * amp * onda * np.exp(-tm / tau) * ataque

    return finalizar(som, fade_out=0.08)


def sirene():
    """Sirene de polícia: dois ciclos de 'wail' (sobe e desce devagar) e um trecho de 'yelp' (rápido)."""
    t = tempo(6.4)
    f = np.empty_like(t)

    wail = t < 4.0
    fase = (t[wail] % 2.0)
    sobe = fase < 1.2
    forma = np.where(sobe, np.sin(math.pi / 2 * fase / 1.2), np.cos(math.pi / 2 * (fase - 1.2) / 0.8))
    f[wail] = 600 + 750 * forma

    yelp = ~wail
    fase = ((t[yelp] - 4.0) % 0.3) / 0.3
    f[yelp] = 700 + 800 * np.sin(math.pi / 2 * fase)

    # Integra a frequência para obter a fase (evita "cliques" na varredura)
    angulo = 2 * math.pi * np.cumsum(f) / SR
    tom = sum(np.sin(k * angulo) / k**1.2 for k in range(1, 7))
    tom = np.tanh(1.8 * tom)  # leve saturação, timbre de alto-falante de sirene
    tom = passa_baixa(tom, 5000)
    return finalizar(tom, pico=0.8, fade_in=0.05, fade_out=0.3)


def convolver(a, b):
    """Convolução rápida (via FFT): aplica a 'resposta' b em cada impulso de a."""
    n = len(a) + len(b) - 1
    tamanho = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(a, tamanho) * np.fft.rfft(b, tamanho), tamanho)[:n]


def campainha(parciais, duracao=0.35):
    """Som de uma batida numa campainha de metal: parciais (freq, amplitude, decaimento)."""
    t = tempo(duracao)
    return sum(a * np.sin(2 * math.pi * f * t) * np.exp(-t / tau) for f, a, tau in parciais)


def telefone():
    """Telefone antigo tocando: o badalo bate 22 vezes por segundo, alternando entre
    duas campainhas de afinações diferentes ("trrrim"). Três toques de 1,2 s."""
    total = 5.2
    golpes_a = np.zeros(int(total * SR))
    golpes_b = np.zeros_like(golpes_a)
    batidas_por_segundo = 22
    for inicio in (0.0, 1.8, 3.6):
        for k in range(int(1.2 * batidas_por_segundo)):
            i = int((inicio + k / batidas_por_segundo) * SR)
            forca = 0.8 + 0.2 * rng.random()
            (golpes_a if k % 2 == 0 else golpes_b)[i] += forca
    sino_a = campainha([(1180, 1.0, 0.25), (2860, 0.55, 0.12), (4270, 0.35, 0.07), (6100, 0.2, 0.04)])
    sino_b = campainha([(1290, 1.0, 0.25), (3080, 0.5, 0.12), (4610, 0.3, 0.07), (6500, 0.18, 0.04)])
    som = (convolver(golpes_a, sino_a) + convolver(golpes_b, sino_b))[: len(golpes_a)]
    return finalizar(som, pico=0.8, fade_in=0.003, fade_out=0.2)


def passa_baixa_variavel(x, corte, q=0.9):
    """Filtro passa-baixa (biquad) com frequência de corte que varia no tempo."""
    corte = np.broadcast_to(corte, x.shape)
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for n in range(len(x)):
        w0 = 2 * math.pi * corte[n] / SR
        alfa = math.sin(w0) / (2 * q)
        c = math.cos(w0)
        b0 = (1 - c) / 2
        yn = (b0 * x[n] + (1 - c) * x1 + b0 * x2 + 2 * c * y1 - (1 - alfa) * y2) / (1 + alfa)
        x2, x1 = x1, x[n]
        y2, y1 = y1, yn
        y[n] = yn
    return y


def trombone():
    """Trombone triste ("wah wah wah waaah"): quatro notas descendo meio tom; a última é
    longa, com vibrato e a surdina abrindo e fechando (o filtro que faz o "wah")."""
    notas = [(293.66, 0.42), (277.18, 0.42), (261.63, 0.42), (246.94, 1.7)]  # Ré, Dó#, Dó, Si
    partes = []
    for i, (f0, duracao) in enumerate(notas):
        t = tempo(duracao)
        ultima = i == len(notas) - 1
        f = np.full_like(t, f0)
        if ultima:
            vibrato = np.minimum(1, t / 0.35)  # o vibrato entra devagar
            f = f0 * (1 + 0.018 * vibrato * np.sin(2 * math.pi * 5.2 * t)) * (1 - 0.03 * t / duracao)
        angulo = 2 * math.pi * np.cumsum(f) / SR
        tom = np.tanh(1.4 * sum(np.sin(k * angulo) / k**0.9 for k in range(1, 12)))  # timbre de metal
        if ultima:
            corte = 500 + 1300 * (0.5 - 0.5 * np.cos(2 * math.pi * 1.4 * t))
        else:
            corte = 450 + 1500 * np.sin(math.pi * t / duracao) ** 1.5
        tom = passa_baixa_variavel(tom, corte)
        envelope = np.minimum(1, t / 0.03) * np.minimum(1, (duracao - t) / 0.08)
        partes += [tom * envelope, np.zeros(int(0.06 * SR))]
    return finalizar(np.concatenate(partes), pico=0.85, fade_in=0.005, fade_out=0.15)


def salvar(nome, amostras):
    pcm = (np.clip(amostras, -1, 1) * 32767).astype("<i2").tobytes()
    os.makedirs(SAIDA, exist_ok=True)
    try:
        import lameenc
    except ImportError:
        caminho = os.path.join(SAIDA, nome + ".wav")
        with wave.open(caminho, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm)
        print(f"lameenc não instalado: gravei {caminho} (converta para .mp3)")
        return
    enc = lameenc.Encoder()
    enc.set_bit_rate(96)
    enc.set_in_sample_rate(SR)
    enc.set_channels(1)
    enc.set_quality(2)
    dados = enc.encode(pcm) + enc.flush()
    caminho = os.path.join(SAIDA, nome + ".mp3")
    with open(caminho, "wb") as arq:
        arq.write(dados)
    print(f"{caminho}: {len(amostras) / SR:.1f} s, {len(dados) / 1024:.0f} KB")


if __name__ == "__main__":
    # A ordem importa: a semente aleatória é a mesma, então espada e sirene saem iguais às anteriores.
    salvar("espada", espada())
    salvar("sirene", sirene())
    salvar("telefone", telefone())
    salvar("trombone", trombone())
