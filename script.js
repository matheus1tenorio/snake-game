// Configuração inicial
const TAMANHO_GRID = 20;
const PAREDE_MIN = 0;
const PAREDE_MAX = TAMANHO_GRID - 1;
const JOGAVEL_MIN = PAREDE_MIN + 1;
const JOGAVEL_MAX = PAREDE_MAX - 1;
let TAMANHO_CELULA = 20;
const PIXELS_CANVAS = 400;

const VELOCIDADE_INICIAL_MS = 140;
const VELOCIDADE_MIN_MS = 60;
const PASSO_VELOCIDADE_MS = 3;

// Elementos DOM
const canvasJogo = document.getElementById('gameCanvas');
const contexto = canvasJogo.getContext('2d');

const elementoPontuacao = document.getElementById('score');
const elementoRecorde = document.getElementById('highscore');
const elementoPontuacaoFinal = document.getElementById('finalScore');
const mensagemNovoRecorde = document.getElementById('newRecordMsg');

const telaInicio = document.getElementById('startScreen');
const telaGameOver = document.getElementById('gameOverScreen');
const telaPausa = document.getElementById('pauseScreen');

const botaoIniciar = document.getElementById('startBtn');
const botaoReiniciar = document.getElementById('restartBtn');
const botaoContinuar = document.getElementById('resumeBtn');
const botaoPausar = document.getElementById('pauseBtn');
const botaoResetar = document.getElementById('resetBtn');
const controleVolume = document.getElementById('volumeSlider');
const controleDirecional = document.getElementById('dpad');
const seletorSkin = document.getElementById('skinSelector');
const imagemCabecaMorta = document.getElementById('deadHeadImg');

// Imagens
const FONTES_IMAGENS = {
  macaVermelha: 'images/apple_alt.png',
  macaVerde: 'images/apple_green.png',
  parede: 'images/wall_block_0.png',
  verde: {
    cabeca: 'images/snake_green_head.png',
    corpo: 'images/snake_green_blob.png',
    morte: 'images/snake_green_xx.png',
  },
  amarelo: {
    cabeca: 'images/snake_yellow_head.png',
    corpo: 'images/snake_yellow_blob.png',
    morte: 'images/snake_yellow_xx.png',
  },
};

let imagens = null;

function carregarImagem(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function carregarTodasImagens() {
  const [
    macaVermelha, macaVerde, parede,
    cabecaVerde, corpoVerde, morteVerde,
    cabecaAmarela, corpoAmarelo, morteAmarela,
  ] = await Promise.all([
    carregarImagem(FONTES_IMAGENS.macaVermelha),
    carregarImagem(FONTES_IMAGENS.macaVerde),
    carregarImagem(FONTES_IMAGENS.parede),
    carregarImagem(FONTES_IMAGENS.verde.cabeca),
    carregarImagem(FONTES_IMAGENS.verde.corpo),
    carregarImagem(FONTES_IMAGENS.verde.morte),
    carregarImagem(FONTES_IMAGENS.amarelo.cabeca),
    carregarImagem(FONTES_IMAGENS.amarelo.corpo),
    carregarImagem(FONTES_IMAGENS.amarelo.morte),
  ]);

  imagens = {
    macaVermelha, macaVerde, parede,
    verde: { cabeca: cabecaVerde, corpo: corpoVerde, morte: morteVerde },
    amarelo: { cabeca: cabecaAmarela, corpo: corpoAmarelo, morte: morteAmarela },
  };
}

// Skin da cobra
const CHAVE_SKIN = 'snakeGame.skin';
let skinAtual = 'green';

function carregarSkin() {
  const salvo = localStorage.getItem(CHAVE_SKIN);
  return salvo === 'yellow' ? 'yellow' : 'green';
}

function salvarSkin(skin) {
  localStorage.setItem(CHAVE_SKIN, skin);
}

// Mapeia o valor salvo para a cor da skin
function chaveImagemDaSkin(skin) {
  return skin === 'yellow' ? 'amarelo' : 'verde';
}

function definirSkin(skin) {
  skinAtual = skin;
  salvarSkin(skin);
  seletorSkin.querySelectorAll('.skin-btn').forEach((botao) => {
    botao.classList.toggle('active', botao.dataset.skin === skin);
  });
  renderizar();
}

seletorSkin.addEventListener('click', (e) => {
  const botao = e.target.closest('.skin-btn');
  if (!botao) return;
  definirSkin(botao.dataset.skin);
});

// Estado do jogo
let cobra, direcao, proximaDirecao, comida, pontuacao, recorde;
let velocidadeMs = VELOCIDADE_INICIAL_MS;
let timeoutLoopJogo = null;
let estadoJogo = 'idle';

// Áudio
let contextoAudio = null;
let volumeGeral = 0.5;

function obterContextoAudio() {
  if (!contextoAudio) {
    contextoAudio = new (window.AudioContext || window.webkitAudioContext)();
  }
  return contextoAudio;
}

function tocarTom(frequencia, duracao, tipo = 'square', escalaVolume = 1) {
  if (volumeGeral <= 0) return;
  try {
    const ctxA = obterContextoAudio();
    const osc = ctxA.createOscillator();
    const ganho = ctxA.createGain();
    osc.type = tipo;
    osc.frequency.value = frequencia;
    ganho.gain.value = volumeGeral * 0.2 * escalaVolume;
    osc.connect(ganho);
    ganho.connect(ctxA.destination);
    osc.start();
    ganho.gain.exponentialRampToValueAtTime(0.0001, ctxA.currentTime + duracao);
    osc.stop(ctxA.currentTime + duracao);
  } catch (e) {
  }
}

const sons = {
  comer: () => tocarTom(660, 0.09, 'square', 1),
  gameOver: () => {
    tocarTom(220, 0.18, 'sawtooth', 1);
    setTimeout(() => tocarTom(140, 0.28, 'sawtooth', 1), 140);
  },
  iniciar: () => {
    tocarTom(440, 0.08, 'triangle', 0.8);
    setTimeout(() => tocarTom(660, 0.1, 'triangle', 0.8), 90);
  },
};

controleVolume.addEventListener('input', () => {
  volumeGeral = Number(controleVolume.value) / 100;
});

// melhor pontuação
const CHAVE_RECORDE = 'snakeGame.highScore';

function carregarRecorde() {
  const salvo = localStorage.getItem(CHAVE_RECORDE);
  return salvo ? parseInt(salvo, 10) : 0;
}

function salvarRecorde(valor) {
  localStorage.setItem(CHAVE_RECORDE, String(valor));
}

// Contagem de maçãs para alternância de cor (a cada 3 vermelhas, 1 verde)
let contadorMacas = 0;

// Inicialização de estado
function resetarEstado() {
  const meio = Math.floor((JOGAVEL_MIN + JOGAVEL_MAX) / 2);
  cobra = [
    { x: meio - 1, y: meio },
    { x: meio - 2, y: meio },
    { x: meio - 3, y: meio },
  ];
  direcao = { x: 1, y: 0 };
  proximaDirecao = { x: 1, y: 0 };
  pontuacao = 0;
  velocidadeMs = VELOCIDADE_INICIAL_MS;
  contadorMacas = 0;
  comida = gerarComida();
  atualizarPontuacaoUI();
}

function gerarComida() {
  let posicao;
  do {
    posicao = {
      x: JOGAVEL_MIN + Math.floor(Math.random() * (JOGAVEL_MAX - JOGAVEL_MIN + 1)),
      y: JOGAVEL_MIN + Math.floor(Math.random() * (JOGAVEL_MAX - JOGAVEL_MIN + 1)),
    };
  } while (cobra.some(segmento => segmento.x === posicao.x && segmento.y === posicao.y));

  contadorMacas += 1;

  const tipo = contadorMacas % 4 === 0 ? 'verde' : 'vermelha';

  return { ...posicao, tipo };
}

function atualizarPontuacaoUI() {
  elementoPontuacao.textContent = pontuacao;
  elementoRecorde.textContent = recorde;
}

// Canvas
function redimensionarCanvas() {
  canvasJogo.width = PIXELS_CANVAS;
  canvasJogo.height = PIXELS_CANVAS;
  TAMANHO_CELULA = PIXELS_CANVAS / TAMANHO_GRID;
}

function desenharFundo() {
  contexto.fillStyle = '#050805';
  contexto.fillRect(0, 0, canvasJogo.width, canvasJogo.height);

  // Grid
  contexto.strokeStyle = 'rgba(77, 255, 136, 0.06)';
  contexto.lineWidth = 1;
  for (let i = 0; i <= TAMANHO_GRID; i++) {
    const pos = i * TAMANHO_CELULA;
    contexto.beginPath();
    contexto.moveTo(pos, 0);
    contexto.lineTo(pos, canvasJogo.height);
    contexto.stroke();
    contexto.beginPath();
    contexto.moveTo(0, pos);
    contexto.lineTo(canvasJogo.width, pos);
    contexto.stroke();
  }
}

function direcaoParaAngulo(dir) {
  if (dir.x === 1) return Math.PI / 2;        // direita
  if (dir.x === -1) return -Math.PI / 2;      // esquerda
  if (dir.y === 1) return Math.PI;            // baixo
  return 0;                                    // cima (padrão)
}

function desenharImagemRotacionada(img, celulaX, celulaY, anguloRad) {
  const x = celulaX * TAMANHO_CELULA;
  const y = celulaY * TAMANHO_CELULA;
  contexto.save();
  contexto.translate(x + TAMANHO_CELULA / 2, y + TAMANHO_CELULA / 2);
  contexto.rotate(anguloRad);
  contexto.drawImage(img, -TAMANHO_CELULA / 2, -TAMANHO_CELULA / 2, TAMANHO_CELULA, TAMANHO_CELULA);
  contexto.restore();
}

function desenharCobra() {
  const skinImagens = imagens ? imagens[chaveImagemDaSkin(skinAtual)] : null;

  cobra.forEach((segmento, indice) => {
    const ehCabeca = indice === 0;

    if (skinImagens && skinImagens.cabeca && skinImagens.corpo) {
      if (ehCabeca) {
        desenharImagemRotacionada(skinImagens.cabeca, segmento.x, segmento.y, direcaoParaAngulo(direcao));
      } else {
        contexto.drawImage(skinImagens.corpo, segmento.x * TAMANHO_CELULA, segmento.y * TAMANHO_CELULA, TAMANHO_CELULA, TAMANHO_CELULA);
      }
      return;
    }

    const x = segmento.x * TAMANHO_CELULA;
    const y = segmento.y * TAMANHO_CELULA;
    contexto.fillStyle = ehCabeca ? '#8dffb0' : '#4dff88';
    contexto.shadowColor = 'rgba(77, 255, 136, 0.7)';
    contexto.shadowBlur = ehCabeca ? 10 : 4;
    const pad = 1.5;
    const r = 4;
    retanguloArredondado(contexto, x + pad, y + pad, TAMANHO_CELULA - pad * 2, TAMANHO_CELULA - pad * 2, r);
    contexto.fill();
  });
  contexto.shadowBlur = 0;
}

function desenharComida() {
  const imagemMaca = imagens ? (comida.tipo === 'verde' ? imagens.macaVerde : imagens.macaVermelha) : null;

  if (imagemMaca) {
    contexto.drawImage(imagemMaca, comida.x * TAMANHO_CELULA, comida.y * TAMANHO_CELULA, TAMANHO_CELULA, TAMANHO_CELULA);
    return;
  }

  const x = comida.x * TAMANHO_CELULA + TAMANHO_CELULA / 2;
  const y = comida.y * TAMANHO_CELULA + TAMANHO_CELULA / 2;
  const raio = TAMANHO_CELULA / 2 - 3;
  contexto.beginPath();
  contexto.arc(x, y, raio, 0, Math.PI * 2);
  contexto.fillStyle = comida.tipo === 'verde' ? '#4dff88' : 'red';
  contexto.shadowColor = comida.tipo === 'verde' ? 'rgba(77, 255, 136, 0.8)' : 'rgba(255, 0, 0, 0.8)';
  contexto.shadowBlur = 12;
  contexto.fill();
  contexto.shadowBlur = 0;
}

function desenharParedes() {
  for (let i = PAREDE_MIN; i <= PAREDE_MAX; i++) {
    desenharCelulaParede(i, PAREDE_MIN);   // cima
    desenharCelulaParede(i, PAREDE_MAX);   // baixo
    desenharCelulaParede(PAREDE_MIN, i);   // esquerda
    desenharCelulaParede(PAREDE_MAX, i);   // direita
  }
}

function desenharCelulaParede(celulaX, celulaY) {
  const x = celulaX * TAMANHO_CELULA;
  const y = celulaY * TAMANHO_CELULA;

  if (imagens && imagens.parede) {
    contexto.drawImage(imagens.parede, x, y, TAMANHO_CELULA, TAMANHO_CELULA);
    return;
  }

  contexto.fillStyle = '#223322';
  contexto.strokeStyle = 'rgba(77, 255, 136, 0.15)';
  contexto.fillRect(x, y, TAMANHO_CELULA, TAMANHO_CELULA);
  contexto.strokeRect(x + 0.5, y + 0.5, TAMANHO_CELULA - 1, TAMANHO_CELULA - 1);
}

function retanguloArredondado(ctxAlvo, x, y, largura, altura, raio) {
  ctxAlvo.beginPath();
  ctxAlvo.moveTo(x + raio, y);
  ctxAlvo.arcTo(x + largura, y, x + largura, y + altura, raio);
  ctxAlvo.arcTo(x + largura, y + altura, x, y + altura, raio);
  ctxAlvo.arcTo(x, y + altura, x, y, raio);
  ctxAlvo.arcTo(x, y, x + largura, y, raio);
  ctxAlvo.closePath();
}

function renderizar() {
  desenharFundo();
  desenharParedes();
  desenharComida();
  desenharCobra();
}

// Loop do jogo
function passoJogo() {
  if (estadoJogo !== 'running') return;

  direcao = proximaDirecao;

  const cabeca = cobra[0];
  const novaCabeca = { x: cabeca.x + direcao.x, y: cabeca.y + direcao.y };

  // Colisão com paredes
  if (
    novaCabeca.x <= PAREDE_MIN ||
    novaCabeca.x >= PAREDE_MAX ||
    novaCabeca.y <= PAREDE_MIN ||
    novaCabeca.y >= PAREDE_MAX
  ) {
    return finalizarJogo();
  }

  // Colisão com o próprio corpo
  if (cobra.some(segmento => segmento.x === novaCabeca.x && segmento.y === novaCabeca.y)) {
    return finalizarJogo();
  }

  cobra.unshift(novaCabeca);

  // Comeu a comida?
  if (novaCabeca.x === comida.x && novaCabeca.y === comida.y) {
    pontuacao += 1;
    atualizarPontuacaoUI();
    sons.comer();
    comida = gerarComida();
    velocidadeMs = Math.max(VELOCIDADE_MIN_MS, velocidadeMs - PASSO_VELOCIDADE_MS);
  } else {
    cobra.pop();
  }

  renderizar();
  timeoutLoopJogo = setTimeout(passoJogo, velocidadeMs);
}

function iniciarJogo() {
  resetarEstado();
  estadoJogo = 'running';
  esconderTodasTelas();
  renderizar();
  sons.iniciar();
  clearTimeout(timeoutLoopJogo);
  timeoutLoopJogo = setTimeout(passoJogo, velocidadeMs);
}

function finalizarJogo() {
  estadoJogo = 'over';
  clearTimeout(timeoutLoopJogo);
  sons.gameOver();

  const ehNovoRecorde = pontuacao > recorde;
  if (ehNovoRecorde) {
    recorde = pontuacao;
    salvarRecorde(recorde);
  }
  atualizarPontuacaoUI();

  elementoPontuacaoFinal.textContent = pontuacao;
  mensagemNovoRecorde.classList.toggle('hidden', !ehNovoRecorde);

  const imagemMorte = imagens ? imagens[chaveImagemDaSkin(skinAtual)].morte : null;
  if (imagemMorte) {
    imagemCabecaMorta.src = imagemMorte.src;
    imagemCabecaMorta.style.display = '';
  } else {
    imagemCabecaMorta.removeAttribute('src');
    imagemCabecaMorta.style.display = 'none';
  }

  mostrarTela(telaGameOver);
}

function alternarPausa() {
  if (estadoJogo === 'running') {
    estadoJogo = 'paused';
    clearTimeout(timeoutLoopJogo);
    mostrarTela(telaPausa);
  } else if (estadoJogo === 'paused') {
    estadoJogo = 'running';
    esconderTodasTelas();
    timeoutLoopJogo = setTimeout(passoJogo, velocidadeMs);
  }
}

// Telas (overlays)
function esconderTodasTelas() {
  [telaInicio, telaGameOver, telaPausa].forEach(el => el.classList.add('hidden'));
}

function mostrarTela(el) {
  esconderTodasTelas();
  el.classList.remove('hidden');
}

// Entrada do teclado
const DIRECOES_TECLA = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  w: { x: 0, y: -1 },
  s: { x: 0, y: 1 },
  a: { x: -1, y: 0 },
  d: { x: 1, y: 0 },
};

function tratarEntradaDirecao(novaDirecao) {
  if (!novaDirecao || estadoJogo !== 'running') return;
  // Impede movimento reverso
  const ehReverso =
    novaDirecao.x === -direcao.x && novaDirecao.y === -direcao.y && (direcao.x !== 0 || direcao.y !== 0);
  if (ehReverso) return;
  proximaDirecao = novaDirecao;
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'p' || e.key === 'P') {
    if (estadoJogo === 'running' || estadoJogo === 'paused') alternarPausa();
    return;
  }

  const dir = DIRECOES_TECLA[e.key];
  if (dir) {
    e.preventDefault();
    tratarEntradaDirecao(dir);
  }
});

// Entrada do touch
let toqueInicialX = 0;
let toqueInicialY = 0;

canvasJogo.addEventListener('touchstart', (e) => {
  const t = e.changedTouches[0];
  toqueInicialX = t.clientX;
  toqueInicialY = t.clientY;
}, { passive: true });

canvasJogo.addEventListener('touchend', (e) => {
  const t = e.changedTouches[0];
  const dx = t.clientX - toqueInicialX;
  const dy = t.clientY - toqueInicialY;

  if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return; // toque muito curto, ignora

  if (Math.abs(dx) > Math.abs(dy)) {
    tratarEntradaDirecao(dx > 0 ? { x: 1, y: 0 } : { x: -1, y: 0 });
  } else {
    tratarEntradaDirecao(dy > 0 ? { x: 0, y: 1 } : { x: 0, y: -1 });
  }
}, { passive: true });

// Entrada D-Pad (mobile)
controleDirecional.addEventListener('click', (e) => {
  const botao = e.target.closest('.dpad-btn');
  if (!botao) return;
  const chaveDirecao = botao.dataset.dir;
  const mapa = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };
  tratarEntradaDirecao(mapa[chaveDirecao]);
});

// Botões
botaoIniciar.addEventListener('click', iniciarJogo);
botaoReiniciar.addEventListener('click', iniciarJogo);
botaoContinuar.addEventListener('click', alternarPausa);
botaoPausar.addEventListener('click', () => {
  if (estadoJogo === 'running' || estadoJogo === 'paused') alternarPausa();
});
botaoResetar.addEventListener('click', () => {
  clearTimeout(timeoutLoopJogo);
  estadoJogo = 'idle';
  resetarEstado();
  renderizar();
  mostrarTela(telaInicio);
});

// Inicialização
async function iniciar() {
  redimensionarCanvas();
  recorde = carregarRecorde();
  skinAtual = carregarSkin();
  seletorSkin.querySelectorAll('.skin-btn').forEach((botao) => {
    botao.classList.toggle('active', botao.dataset.skin === skinAtual);
  });
  resetarEstado();
  await carregarTodasImagens();
  renderizar();
  mostrarTela(telaInicio);
}

window.addEventListener('resize', () => {
  redimensionarCanvas();
  renderizar();
});

iniciar();