// Last frontend build step: change display strings only, preserving existing identifiers.
import { readFileSync, writeFileSync } from "node:fs";
const changes = {
  "pages/dashboard/DashboardHome.tsx": [
    ['"Vídeo com efeito"', '"Imagem com efeito"', 2],
    ['Crie vídeos com efeito de movimento', 'Adicione efeitos de movimento às imagens', 1],
    ['label: "Com Vídeos"', 'label: "Com efeito"', 1],
  ],
  "components/layout/SidebarLayout.tsx": [
    ['"Vídeo com efeito"', '"Imagem com efeito"', 2],
  ],
  "pages/dashboard/CreativeGenerator.tsx": [
    ['"Vídeo com efeito"', '"Imagem com efeito"', 1],
    ['Transforme uma imagem em vídeo com efeito.', 'Adicione efeitos de movimento a uma imagem.', 1],
    ['Saldo de vídeo com efeito', 'Saldo de imagem com efeito', 2],
  ],
  "components/creative/ImageMotionExecution.tsx": [
    ['/> Gerar Vídeo</>', '/> Gerar Imagem com efeito</>', 1],
    ['/> Gerando vídeo...</>', '/> Gerando imagem com efeito...</>', 1],
    ['description: "Vídeo salvo na Biblioteca."', 'description: "Imagem com efeito salva na Biblioteca."', 1],
  ],
  "pages/dashboard/Billing.tsx": [
    ['Pacotes de Vídeo com Efeito</p>', 'Pacotes de Imagem com efeito</p>', 1],
    ['Gerar Vídeo com Efeito (Opcional - consultar pacote)', 'Imagem com efeito (Opcional - consultar pacote)', 3],
    ['title: "Pacote de vídeos adicionado", description: "Seus vídeos foram adicionados ao saldo da conta."', 'title: "Pacote de imagem com efeito adicionado", description: "Suas imagens com efeito foram adicionadas ao saldo da conta."', 1],
    ['vídeo{videoBalance !== 1 ? "s" : ""} disponível{videoBalance !== 1 ? "is" : ""}', '{videoBalance === 1 ? "imagem com efeito disponível" : "imagens com efeito disponíveis"}', 1],
    ['>vídeos</p>', '>imagens com efeito</p>', 1],
    ['"Criar Vídeo",', '"Imagem com efeito",', 1],
  ],
  "pages/dashboard/Credits.tsx": [
    ['return "Compra de vídeos"', 'return "Compra de imagens com efeito"', 1],
    ['" vídeo" : " vídeos"', '" imagem com efeito" : " imagens com efeito"', 1],
    ['"vídeo" : "vídeos"', '"imagem com efeito" : "imagens com efeito"', 1],
    ['>Vídeos com efeito</span>', '>Imagens com efeito</span>', 1],
  ],
  "pages/dashboard/Projects.tsx": [
    ['label: "Vídeo com Efeito"', 'label: "Imagem com efeito"', 2],
    ['scripts de vídeo, vídeos com efeito, prompts', 'scripts de vídeo, imagens com efeito, prompts', 1],
  ],
  "pages/dashboard/History.tsx": [
    ['video_effect: "vídeo com efeito"', 'video_effect: "imagem com efeito"', 1],
  ],
  "pages/dashboard/Analytics.tsx": [
    ['video_effect: { label: "Vídeo com Efeito"', 'video_effect: { label: "Imagem com efeito"', 1],
  ],
  "pages/dashboard/SavedPrompts.tsx": [
    ['{tipo}\n                </button>', '{tipo === "Vídeo com Imagem" ? "Imagem com efeito" : tipo}\n                </button>', 1],
    ['>{pendingTipo}</p>', '>{pendingTipo === "Vídeo com Imagem" ? "Imagem com efeito" : pendingTipo}</p>', 1],
  ],
  "pages/admin/AdminOverview.tsx": [
    ['"Video Effect": "Vídeo com Efeito"', '"Video Effect": "Imagem com efeito"', 1],
    ['return "Vídeos com efeito gerados"', 'return "Imagens com efeito geradas"', 1],
  ],
  "pages/admin/AdminAnalytics.tsx": [
    ['"Video Effect": "Vídeo com Efeito"', '"Video Effect": "Imagem com efeito"', 1],
  ],
  "pages/admin/AdminActivity.tsx": [
    ['return "Vídeo com Efeito"', 'return "Imagem com efeito"', 1],
    ['video_effect: "Vídeo com Efeito"', 'video_effect: "Imagem com efeito"', 1],
  ],
  "lib/eventTranslations.ts": [
    ['video_effect: "Vídeo com Efeito"', 'video_effect: "Imagem com efeito"', 1],
  ],
  "pages/HelpPage.tsx": [
    ['imagens e vídeos com efeito', 'imagens e imagens com efeito', 2],
    ['Como gerar um vídeo com IA?', 'Como gerar uma imagem com efeito?', 1],
    ['Acesse o módulo <strong className="text-zinc-300">Criar Imagem e Vídeo</strong> no menu lateral. Na aba "Vídeo", descreva o que deseja gerar e clique em "Gerar Vídeo". É necessário ter saldo de vídeos disponível — adquira um pacote na página de Faturamento.', 'Acesse <strong className="text-zinc-300">Imagem com efeito</strong> no menu lateral. Selecione uma imagem, descreva o movimento desejado e clique em "Gerar Imagem com efeito". É necessário ter saldo disponível — adquira um pacote na página de Faturamento.', 1],
    ['Onde fica o módulo de vídeo?', 'Onde fica o módulo de imagem com efeito?', 1],
    ['O módulo de geração de vídeos está dentro do <strong className="text-zinc-300">Criar Imagem e Vídeo</strong>, acessível pelo menu lateral. Ele reúne a criação de imagens e vídeos com IA em um único lugar.', 'O módulo <strong className="text-zinc-300">Imagem com efeito</strong> está acessível pelo menu lateral, ao lado de Gerar imagem.', 1],
    ['Como adquirir saldo para gerar vídeos?', 'Como adquirir saldo de imagem com efeito?', 1],
    ['escolha um pacote de vídeos (5, 7 ou 10 vídeos)', 'escolha um pacote de imagem com efeito', 1],
    ['Criar Imagem e Vídeo gera os dois tipos de conteúdo?', 'Gerar imagem e Imagem com efeito usam o mesmo saldo?', 1],
    ['Sim. O módulo <strong className="text-zinc-300">Criar Imagem e Vídeo</strong> possui uma área para imagens e outra para vídeos com efeito. Cada imagem gerada consome 1 unidade de imagem e cada vídeo com efeito consome 1 unidade de vídeo.', 'Não. Cada imagem gerada consome 1 unidade de imagem e cada imagem com efeito consome 1 unidade do saldo de imagens com efeito.', 1],
    ['Criar Imagem e Vídeo\n', 'Gerar imagem e Imagem com efeito\n', 1],
  ],
};
const next = [];
for (const [file, pairs] of Object.entries(changes)) {
  const url = new URL("../src/" + file, import.meta.url);
  let source = readFileSync(url, "utf8");
  for (const [before, after, expected] of pairs) {
    const actual = source.split(before).length - 1;
    if (actual === 0 && source.includes(after)) continue;
    if (actual !== expected) throw new Error(`image-effect labels: ${file}: expected ${expected}, got ${actual}: ${before}`);
    source = source.replaceAll(before, after);
  }
  next.push([url, source]);
}
for (const [url, source] of next) writeFileSync(url, source);
console.log("IMAGE_EFFECT_DISPLAY_LABELS_OK: " + next.length + " frontend display files");
