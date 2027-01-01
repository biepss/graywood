// O mundo do mapa do Sonhar: o continente que o usuário e o Claude montaram no Inkarnate ("O Sonhar - Continente").
// Uma unidade é um pixel do desenho exportado (8192 × 8192). Os nomes dos lugares já estão pintados nele.
// Desde a v178, a segunda versão do desenho (praias, rios, relevo e o Monte Hua). As imagens (fundo/sonhar/continente/) saem de mapa-continente/preparar.py: inteiro.webp (o mapa todo, pequeno),
// 1/ e 2/ (ladrilhos de 1024 px do mapa em 4096 e em 8192) e movimento.webp (água, distância da costa e lava).
export const W = 8192, H = 8192;
// o Jardim das Hespérides: o centro e a largura da ilha do site, que fica por cima da ilhota desenhada
export const JARDIM = [4430, 1590], LARGURA_JARDIM = 620;
// o contorno da costa da ilha (para o toque e o realce)
export const CONTORNO_JARDIM = [[4718, 1590], [4727, 1633], [4728, 1678], [4685, 1707], [4644, 1727], [4614, 1750], [4578, 1761], [4531, 1747], [4497, 1738], [4474, 1739], [4451, 1738], [4430, 1733], [4409, 1734], [4387, 1737], [4361, 1740], [4335, 1738], [4306, 1733], [4267, 1731], [4244, 1710], [4200, 1695], [4152, 1672], [4117, 1635], [4121, 1590], [4128, 1547], [4144, 1506], [4175, 1473], [4208, 1447], [4258, 1441], [4294, 1433], [4327, 1430], [4355, 1426], [4382, 1426], [4406, 1421], [4430, 1416], [4455, 1415], [4482, 1413], [4511, 1412], [4546, 1409], [4580, 1417], [4611, 1433], [4639, 1455], [4662, 1484], [4674, 1518], [4682, 1554]];
// onde a câmera começa
export const INICIO = [4096, 2950];
// os níveis de nitidez: [pasta, lados do mapa em ladrilhos, a partir de quantos pixels da tela por unidade]
export const NIVEIS = [[1, 4, 0.27], [2, 8, 0.58]];
// as regiões conhecidas: o contorno de cada uma e para onde a câmera olha (centro e tamanho)
// casa-no-riacho: a casinha desenhada na ponta do lago, no fim da trilha do Vale Verde (o usuário marcou o lugar)
export const REGIOES = {
  'casa-no-riacho': { pontos: [[2208, 3425], [2262, 3385], [2340, 3372], [2402, 3402], [2418, 3458], [2384, 3506], [2322, 3534], [2252, 3518], [2212, 3478]], foco: [2320, 3450, 900, 620] },
  'floresta-4': { pontos: [[2740, 2300], [2950, 2370], [3050, 2500], [3180, 2560], [3300, 2640], [3420, 2650], [3500, 2760], [3490, 2900], [3420, 3060], [3440, 3160], [3330, 3260], [3200, 3320], [3060, 3420], [2860, 3400], [2700, 3440], [2540, 3380], [2470, 3260], [2480, 3100], [2440, 2960], [2270, 2860], [2270, 2740], [2340, 2600], [2480, 2560], [2600, 2520], [2640, 2420]], foco: [2885, 2870, 1230, 1140] },
  'floresta-2': { pontos: [[4960, 3240], [5130, 3280], [5230, 3330], [5360, 3290], [5560, 3240], [5620, 3150], [5750, 3200], [5890, 3280], [5990, 3380], [6090, 3560], [6080, 3800], [6040, 4000], [6060, 4150], [5900, 4180], [5700, 4170], [5540, 4070], [5420, 4010], [5300, 4040], [5130, 3990], [4880, 3980], [4790, 3860], [4830, 3620], [4900, 3480], [4900, 3340]], foco: [5440, 3665, 1300, 1030] },
  'pantano': { pontos: [[4130, 2640], [4300, 2640], [4400, 2620], [4480, 2690], [4640, 2780], [4800, 2790], [4800, 2930], [4900, 2990], [5080, 3000], [5130, 3060], [5080, 3200], [4960, 3230], [4890, 3330], [4860, 3480], [4800, 3620], [4640, 3720], [4440, 3700], [4250, 3580], [4110, 3500], [4090, 3300], [4170, 3100], [4190, 2950], [4110, 2850], [4110, 2720]], foco: [4610, 3170, 1040, 1100] },
};
