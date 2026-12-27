/**
 * Ícones desenhados da interface (SVG inline, sem imagem externa e
 * sem emoji — pedido do Thiago: emoji novo nem glifo tem em aparelho
 * antigo, galho e pedra apareciam em branco nas células).
 *
 * Um desenho por item/ferramenta/construção e pelos símbolos da
 * interface, coerente com o objeto no mundo: galho marrom com
 * raminhos, pedra facetada cinza, concha em leque rosada, bambu
 * verde com nós, e assim por diante. Variações grandes ganham
 * desenho próprio (maior/reforçado), não o mesmo ícone repetido.
 */

const PATHS: Record<string, string> = {
  // --- Recursos ------------------------------------------------------
  galho:
    '<path d="M14 54 L48 12" stroke="#5d7a38" stroke-width="7"/><path d="M30 34 L18 24 M39 23 L46 11 M23 43 L11 39" stroke="#5d7a38" stroke-width="4"/><path d="M18 24 q-11 -2 -13 -12 q11 0 14 8 Z" fill="#7fae4e"/><path d="M46 11 q3 -9 11 -10 q-1 10 -9 12 Z" fill="#87c25e"/><circle cx="48" cy="12" r="3.4" fill="#d8e6b8"/>',
  pedra:
    '<path d="M9 45 L17 20 L38 11 L55 25 L51 47 L28 53 Z" fill="#8d8578"/><path d="M17 20 L34 33 L51 47 M34 33 L38 11 M9 45 L34 33" stroke="#6e675c" stroke-width="2.4" fill="none"/><path d="M17 20 L38 11 L34 33 Z" fill="#a79c8c"/>',
  fibra:
    '<path d="M32 57 C30 39 25 24 13 11 M32 57 C32 37 32 20 32 7 M32 57 C34 39 40 24 51 13" stroke="#5d8a3d" stroke-width="4" fill="none"/><path d="M13 11 q-7 1 -8 9 q8 1 11 -4 Z" fill="#7fae4e"/><path d="M51 13 q7 0 8 8 q-8 2 -12 -3 Z" fill="#7fae4e"/>',
  fruta:
    '<circle cx="32" cy="38" r="17" fill="#c93b2e"/><path d="M32 22 C32 15 35 11 40 8" stroke="#7a5230" stroke-width="4" fill="none"/><path d="M40 8 q10 -3 12 5 q-9 4 -12 -5 Z" fill="#5d8a3d"/><ellipse cx="25" cy="31" rx="5" ry="7" fill="#e0685a"/>',
  fruta_dourada:
    '<circle cx="32" cy="38" r="17" fill="#e8a33d"/><path d="M32 22 C32 15 35 11 40 8" stroke="#7a5230" stroke-width="4" fill="none"/><path d="M40 8 q10 -3 12 5 q-9 4 -12 -5 Z" fill="#5d8a3d"/><ellipse cx="25" cy="31" rx="5" ry="7" fill="#f4c46a"/>',
  concha:
    '<path d="M32 55 L11 31 A25 25 0 0 1 53 31 Z" fill="#f2c9b8"/><path d="M32 55 L17 22 M32 55 L32 13 M32 55 L47 22 M32 55 L12 38 M32 55 L52 38" stroke="#d99a82" stroke-width="2.6" fill="none"/><path d="M11 31 A25 25 0 0 1 53 31" stroke="#e8b09a" stroke-width="3" fill="none"/>',
  concha_agua:
    '<path d="M32 55 L11 31 A25 25 0 0 1 53 31 Z" fill="#f2c9b8"/><path d="M32 55 L17 22 M32 55 L47 22" stroke="#d99a82" stroke-width="2.6" fill="none"/><ellipse cx="32" cy="30" rx="17" ry="6" fill="#5aa7c9"/><path d="M48 8 q6 8 0 12 q-6 -4 0 -12 Z" fill="#5aa7c9"/>',
  erva:
    '<path d="M32 57 L32 30" stroke="#4c7a38" stroke-width="4"/><path d="M32 38 q-14 1 -18 -12 q13 -2 18 8 Z" fill="#6fae4e"/><path d="M32 32 q14 1 18 -12 q-13 -2 -18 8 Z" fill="#87c25e"/><path d="M32 30 q-3 -13 4 -20 q7 9 -1 19 Z" fill="#5d9a44"/>',
  bambu:
    '<path d="M24 58 L28 8" stroke="#7fae4e" stroke-width="8"/><path d="M40 58 L43 14" stroke="#6a9a42" stroke-width="7"/><path d="M25 40 L30 40 M27 22 L32 22 M41 36 L46 36" stroke="#4c7a38" stroke-width="3"/><path d="M30 14 q12 -8 20 -4 q-6 9 -20 4 Z" fill="#87c25e"/>',
  flor:
    '<path d="M32 58 L32 36" stroke="#4c7a38" stroke-width="4"/><circle cx="32" cy="18" r="7" fill="#e87aa8"/><circle cx="19" cy="26" r="7" fill="#f0a0c0"/><circle cx="45" cy="26" r="7" fill="#f0a0c0"/><circle cx="23" cy="37" r="6" fill="#e87aa8"/><circle cx="41" cy="37" r="6" fill="#e87aa8"/><circle cx="32" cy="28" r="6" fill="#f4c46a"/>',
  madeira:
    '<path d="M12 46 L44 14" stroke="#8a6238" stroke-width="13"/><ellipse cx="46" cy="12" rx="8" ry="6" fill="#c9a06a" transform="rotate(-45 46 12)"/><ellipse cx="46" cy="12" rx="4" ry="3" fill="none" stroke="#a97c4c" stroke-width="2" transform="rotate(-45 46 12)"/><path d="M18 50 L38 30" stroke="#6e4c28" stroke-width="2.4"/>',
  tabua:
    '<path d="M8 22 L52 14 L56 34 L12 42 Z" fill="#b0824e"/><path d="M12 42 L56 34 L54 44 L10 52 Z" fill="#8a6238"/><path d="M14 30 L50 23 M18 38 L46 32" stroke="#8a6238" stroke-width="2.2"/><circle cx="18" cy="27" r="2" fill="#6e4c28"/><circle cx="46" cy="21" r="2" fill="#6e4c28"/>',
  metal:
    '<path d="M14 44 L30 18 L50 18 L42 44 Z" fill="#aab4bc"/><path d="M30 18 L38 32 L42 44 M14 44 L38 32 L50 18" stroke="#7e8a94" stroke-width="2.4" fill="none"/><path d="M30 18 L50 18 L38 32 Z" fill="#c7d0d8"/>',
  corda:
    '<circle cx="29" cy="29" r="17" fill="none" stroke="#c2a878" stroke-width="5"/><circle cx="29" cy="29" r="9" fill="none" stroke="#a98c5a" stroke-width="4"/><path d="M42 41 q11 5 9 15" stroke="#c2a878" stroke-width="5" fill="none"/>',
  corda_grossa:
    '<circle cx="28" cy="28" r="18" fill="none" stroke="#b08c54" stroke-width="9"/><circle cx="28" cy="28" r="8" fill="none" stroke="#96763f" stroke-width="6"/><path d="M43 42 q11 5 9 15" stroke="#b08c54" stroke-width="8" fill="none"/><path d="M15 17 l6 5 M41 15 l-5 6 M13 40 l7 -3" stroke="#7a5f30" stroke-width="2.6"/>',
  tecido:
    '<path d="M14 14 L50 14 L54 50 L10 50 Z" fill="#7a9ab8"/><path d="M14 26 L52 26 M12 38 L53 38 M24 14 L22 50 M38 14 L40 50" stroke="#5d7d9c" stroke-width="2.4"/><path d="M14 14 L50 14 L54 50 L10 50 Z" fill="none" stroke="#4c6884" stroke-width="2.6"/>',
  fogueira:
    '<path d="M13 53 L51 44 M13 44 L51 53" stroke="#7a5230" stroke-width="6"/><path d="M32 8 C23 21 20 29 27 38 C23 29 34 22 32 8 C41 19 44 28 37 38 C42 30 36 20 32 8 Z" fill="#e87a2e"/><path d="M32 22 C28 29 28 34 32 38 C36 34 36 28 32 22 Z" fill="#f4c46a"/><circle cx="11" cy="55" r="4.4" fill="#8d8578"/><circle cx="53" cy="55" r="4.4" fill="#8d8578"/><circle cx="32" cy="57" r="4.4" fill="#a79c8c"/>',
  fogueira_grande:
    '<path d="M8 54 L56 43 M8 43 L56 54" stroke="#7a5230" stroke-width="7"/><path d="M32 3 C21 18 17 28 25 39 C20 28 34 20 32 3 C43 16 47 27 39 39 C45 29 37 17 32 3 Z" fill="#e87a2e"/><path d="M32 18 C27 27 27 34 32 39 C37 34 37 26 32 18 Z" fill="#f4c46a"/><circle cx="8" cy="56" r="5" fill="#8d8578"/><circle cx="56" cy="56" r="5" fill="#8d8578"/><circle cx="20" cy="58" r="4.6" fill="#a79c8c"/><circle cx="44" cy="58" r="4.6" fill="#a79c8c"/>',
  abrigo:
    '<path d="M9 54 L32 13 L55 54" stroke="#7a5230" stroke-width="5" fill="none"/><path d="M19 54 L32 30 L45 54 Z" fill="#5d8a3d"/><path d="M15 41 L49 41" stroke="#6a9a42" stroke-width="4"/>',
  abrigo_reforcado:
    '<path d="M6 55 L32 9 L58 55" stroke="#6e4c28" stroke-width="6" fill="none"/><path d="M17 55 L32 26 L47 55 Z" fill="#4c7a38"/><path d="M12 38 L52 38 M16 47 L48 47" stroke="#5d8a3d" stroke-width="4.4"/><path d="M32 9 L32 55" stroke="#6e4c28" stroke-width="3.4"/>',
  mesa:
    '<path d="M6 22 L58 22 L54 30 L10 30 Z" fill="#b0824e"/><path d="M14 30 L12 55 M50 30 L52 55" stroke="#8a6238" stroke-width="6"/><path d="M12 44 L52 44" stroke="#8a6238" stroke-width="4"/>',
  carne_crua:
    '<path d="M14 38 C10 24 24 10 38 13 C52 16 57 30 50 42 C43 54 26 57 18 49 Z" fill="#c9574a"/><path d="M22 30 C27 22 38 20 44 26" stroke="#e88a7a" stroke-width="4" fill="none"/><circle cx="20" cy="48" r="5" fill="#f2e4c8"/><circle cx="14" cy="54" r="4" fill="#f2e4c8"/>',
  carne_assada:
    '<path d="M14 38 C10 24 24 10 38 13 C52 16 57 30 50 42 C43 54 26 57 18 49 Z" fill="#9a5a30"/><path d="M20 28 l10 8 M32 20 l10 8 M24 42 l10 -6" stroke="#6e3d1e" stroke-width="3.4"/><circle cx="20" cy="48" r="5" fill="#f2e4c8"/><circle cx="14" cy="54" r="4" fill="#f2e4c8"/>',
  couro:
    '<path d="M18 10 L46 10 L54 24 L48 54 L34 47 L20 54 L10 26 Z" fill="#b0824e"/><path d="M18 10 L24 24 M46 10 L40 24 M20 54 L26 40 M48 54 L42 40" stroke="#8a6238" stroke-width="2.6" fill="none"/><ellipse cx="32" cy="32" rx="9" ry="12" fill="#c49a68"/>',
  osso:
    '<path d="M20 44 L44 20" stroke="#f2e4c8" stroke-width="9"/><circle cx="17" cy="41" r="7" fill="#f2e4c8"/><circle cx="23" cy="50" r="7" fill="#efe0c0"/><circle cx="41" cy="14" r="7" fill="#f2e4c8"/><circle cx="50" cy="21" r="7" fill="#efe0c0"/>',
  pena:
    '<path d="M46 6 C30 12 18 28 16 50 L12 58 L20 54 C40 50 52 30 46 6 Z" fill="#eef2f4"/><path d="M44 10 C34 24 24 40 16 54" stroke="#aab8c0" stroke-width="3" fill="none"/><path d="M36 22 l10 -2 M29 34 l11 -1 M23 45 l10 0" stroke="#c8d4da" stroke-width="2.6"/>',
  cinza:
    '<path d="M10 52 C16 38 26 32 34 34 C44 32 52 40 55 52 Z" fill="#b9b3aa"/><path d="M18 48 C24 40 34 38 42 42" stroke="#8f887e" stroke-width="3" fill="none"/><circle cx="27" cy="30" r="3" fill="#cfc9c0"/><circle cx="39" cy="24" r="2.4" fill="#cfc9c0"/><path d="M32 18 C29 13 33 10 31 5" stroke="#a9a29a" stroke-width="3" fill="none"/>',
  galho_seco:
    '<path d="M14 54 L48 12" stroke="#8a6a44" stroke-width="6"/><path d="M30 34 L17 26 M39 23 L47 10 M23 43 L10 40 M34 28 L30 15" stroke="#8a6a44" stroke-width="3.6"/><circle cx="48" cy="12" r="3.2" fill="#c9a06a"/>',
  tripe:
    '<path d="M32 8 L12 56 M32 8 L52 56 M32 8 L32 56" stroke="#7a5230" stroke-width="5.4"/><path d="M25 15 L39 15" stroke="#c2a878" stroke-width="5"/><path d="M32 18 L32 30" stroke="#8a7a68" stroke-width="3.4"/><path d="M23 42 C21 33 29 28 36 30 C44 32 46 40 41 46 C36 52 26 50 23 42 Z" fill="#9a5a30"/><path d="M18 58 L46 58" stroke="#e87a2e" stroke-width="4"/>',
  carne_queimada:
    '<path d="M14 38 C10 24 24 10 38 13 C52 16 57 30 50 42 C43 54 26 57 18 49 Z" fill="#2e2622"/><path d="M20 28 l10 8 M32 20 l10 8 M24 42 l10 -6" stroke="#120e0c" stroke-width="3.4"/><path d="M28 12 C25 7 30 5 28 1 M40 13 C37 8 42 6 40 2" stroke="#a9a29a" stroke-width="3" fill="none"/><circle cx="20" cy="48" r="5" fill="#d8cbb0"/>',
  patio:
    '<ellipse cx="32" cy="42" rx="26" ry="13" fill="#c9b18a"/><ellipse cx="32" cy="42" rx="26" ry="13" fill="none" stroke="#8a7a68" stroke-width="3" stroke-dasharray="5 5"/><path d="M14 48 L50 36" stroke="#7a5230" stroke-width="7"/><path d="M16 40 L48 29" stroke="#8a6238" stroke-width="7"/><ellipse cx="50" cy="36" rx="4.4" ry="3.6" fill="#c9a06a"/><ellipse cx="48" cy="29" rx="4.4" ry="3.6" fill="#d8b47e"/><path d="M10 30 L10 16 M54 30 L54 16" stroke="#6e4c28" stroke-width="4.4"/>',
  caranguejo:
    '<ellipse cx="32" cy="36" rx="15" ry="10" fill="#d95f3d"/><circle cx="26" cy="26" r="3" fill="#8a3420"/><circle cx="38" cy="26" r="3" fill="#8a3420"/><circle cx="12" cy="24" r="8" fill="#e87a4e"/><circle cx="52" cy="24" r="8" fill="#e87a4e"/><path d="M18 44 L8 52 M22 47 L14 57 M46 44 L56 52 M42 47 L50 57" stroke="#c24e30" stroke-width="4"/>',
  gaivota:
    '<path d="M8 34 C20 18 30 24 32 32 C34 24 44 18 56 34 C46 30 38 32 34 40 L30 40 C26 32 18 30 8 34 Z" fill="#eef2f4"/><circle cx="32" cy="38" r="6" fill="#f7fafc"/><path d="M37 38 L48 41 L37 44 Z" fill="#e8a33d"/><circle cx="34" cy="36" r="1.8" fill="#33414a"/>',
  tartaruga:
    '<ellipse cx="32" cy="36" rx="19" ry="13" fill="#5d8a4a"/><path d="M20 28 L32 22 L44 28 L40 42 L24 42 Z" fill="#7fae5e"/><circle cx="54" cy="32" r="6" fill="#8ab86a"/><path d="M18 48 L12 56 M44 48 L50 56" stroke="#6a9a52" stroke-width="6"/>',
  porco:
    '<ellipse cx="30" cy="34" rx="19" ry="13" fill="#7a5a44"/><circle cx="49" cy="30" r="9" fill="#8a6a50"/><ellipse cx="56" cy="33" rx="4" ry="5" fill="#c49a8a"/><path d="M44 22 L40 13 L50 17 Z" fill="#6e4c36"/><path d="M18 46 L17 57 M38 46 L39 57" stroke="#6e4c36" stroke-width="6"/><circle cx="51" cy="28" r="1.8" fill="#2e2018"/>',
  peixe:
    '<path d="M8 32 C20 16 40 14 52 32 C40 50 20 48 8 32 Z" fill="#5aa7c9"/><path d="M10 32 L2 20 L4 44 Z" fill="#3d84a8"/><path d="M30 20 C34 28 34 36 30 44" stroke="#8fc6de" stroke-width="3.4" fill="none"/><circle cx="44" cy="28" r="2.6" fill="#17384a"/>',
  peixe_assado:
    '<path d="M8 32 C20 16 40 14 52 32 C40 50 20 48 8 32 Z" fill="#b07a42"/><path d="M10 32 L2 20 L4 44 Z" fill="#8a5a30"/><path d="M24 24 l7 7 M34 21 l7 7 M25 40 l7 -6" stroke="#6e3d1e" stroke-width="3.2"/><circle cx="44" cy="28" r="2.6" fill="#2e1c10"/><path d="M30 12 C27 7 32 5 30 1 M42 13 C39 8 44 6 42 2" stroke="#c9c2b4" stroke-width="3" fill="none"/>',
  lagarto:
    '<path d="M8 48 C20 34 34 28 48 30 L58 24 L52 38 C40 46 24 52 12 56 Z" fill="#7fa34a"/><path d="M12 52 C6 58 2 60 0 62 L14 58" fill="#64863a"/><circle cx="50" cy="30" r="2.4" fill="#2e3d1a"/><path d="M24 42 L18 54 M40 40 L38 54" stroke="#64863a" stroke-width="5"/><path d="M20 38 q8 -5 16 -3" stroke="#d8c95e" stroke-width="3.4" fill="none"/>',
  cabra:
    '<ellipse cx="29" cy="35" rx="18" ry="12" fill="#d8cbb8"/><circle cx="49" cy="28" r="8" fill="#e6dccb"/><path d="M45 21 C40 10 31 8 27 13 M52 21 C50 10 42 6 37 10" stroke="#8a7a68" stroke-width="4" fill="none"/><path d="M53 34 l3 8 l-7 -2 Z" fill="#b89a78"/><path d="M18 46 L17 58 M38 46 L39 58" stroke="#cbb99e" stroke-width="6"/><circle cx="51" cy="26" r="1.8" fill="#33261a"/>',
  garca:
    '<ellipse cx="28" cy="38" rx="17" ry="10" fill="#e8edf0"/><path d="M40 34 C48 28 44 18 50 12" stroke="#e8edf0" stroke-width="7" fill="none"/><circle cx="51" cy="11" r="5" fill="#f7fafc"/><path d="M55 11 L64 14 L55 16 Z" fill="#e8b83d"/><path d="M24 47 L23 60 M34 47 L35 60" stroke="#5d6a72" stroke-width="3.4"/><path d="M14 34 C22 28 34 28 42 34" stroke="#a9bfcc" stroke-width="4" fill="none"/>',
  borboleta:
    '<ellipse cx="18" cy="24" rx="14" ry="10" fill="#e87aa8" transform="rotate(-28 18 24)"/><ellipse cx="46" cy="24" rx="14" ry="10" fill="#e87aa8" transform="rotate(28 46 24)"/><ellipse cx="20" cy="43" rx="11" ry="9" fill="#9a6ad8" transform="rotate(24 20 43)"/><ellipse cx="44" cy="43" rx="11" ry="9" fill="#9a6ad8" transform="rotate(-24 44 43)"/><path d="M32 14 L32 52" stroke="#3d2c4a" stroke-width="6"/><path d="M32 14 C27 6 21 4 17 6 M32 14 C37 6 43 4 47 6" stroke="#3d2c4a" stroke-width="3" fill="none"/><circle cx="18" cy="23" r="3" fill="#f4e6f8"/><circle cx="46" cy="23" r="3" fill="#f4e6f8"/>',

  onca:
    '<ellipse cx="29" cy="35" rx="19" ry="12" fill="#d8a84e"/><circle cx="49" cy="29" r="9" fill="#e2b45e"/><path d="M43 22 l-3 -7 l8 3 M53 22 l3 -7 l-8 3" fill="#d8a84e"/><circle cx="20" cy="30" r="3" fill="#3a2812"/><circle cx="31" cy="38" r="2.6" fill="#3a2812"/><circle cx="38" cy="28" r="2.4" fill="#3a2812"/><circle cx="14" cy="39" r="2.4" fill="#3a2812"/><path d="M11 32 C4 28 3 20 7 15" stroke="#d8a84e" stroke-width="5" fill="none"/><path d="M18 46 L17 58 M39 46 L40 58" stroke="#c9983e" stroke-width="6"/><circle cx="51" cy="27" r="1.9" fill="#2a1a08"/><path d="M52 35 l5 2 l-5 3 Z" fill="#fff6e0"/>',
  javali:
    '<ellipse cx="29" cy="35" rx="20" ry="13" fill="#4c3826"/><circle cx="49" cy="31" r="10" fill="#5d4630"/><ellipse cx="57" cy="35" rx="4" ry="5" fill="#a87a68"/><path d="M50 38 C54 34 54 28 51 24 M45 39 C48 35 48 30 46 26" stroke="#f7ecd2" stroke-width="3.6" fill="none"/><path d="M22 23 l4 -9 l4 8 l5 -10 l4 9" fill="#2e2014"/><path d="M18 47 L17 58 M39 47 L40 58" stroke="#463222" stroke-width="6"/><circle cx="51" cy="29" r="1.9" fill="#1e140c"/>',

  cachorro:
    '<ellipse cx="29" cy="36" rx="18" ry="12" fill="#c98a4e"/><circle cx="48" cy="29" r="10" fill="#d89a5a"/><path d="M41 21 l-2 -10 l9 5 M53 20 l3 -9 l5 8" fill="#b87a3e"/><ellipse cx="56" cy="34" rx="5" ry="4" fill="#e8c9a0"/><path d="M12 30 C5 24 4 16 9 11" stroke="#c98a4e" stroke-width="6" fill="none"/><path d="M18 47 L17 58 M39 47 L40 58" stroke="#b87a3e" stroke-width="6"/><circle cx="50" cy="27" r="1.9" fill="#2e1c10"/><circle cx="59" cy="32" r="2.2" fill="#2e1c10"/>',
  gato:
    '<ellipse cx="29" cy="37" rx="17" ry="11" fill="#8a8f96"/><circle cx="48" cy="30" r="9" fill="#9aa0a6"/><path d="M41 24 l-2 -10 l9 6 M52 23 l2 -10 l7 8" fill="#7a7f86"/><path d="M13 34 C4 32 2 22 7 15" stroke="#8a8f96" stroke-width="5" fill="none"/><path d="M20 28 q4 6 0 12 M30 27 q4 7 0 13" stroke="#5d6268" stroke-width="3" fill="none"/><path d="M18 47 L17 58 M38 47 L39 58" stroke="#7a7f86" stroke-width="6"/><circle cx="50" cy="28" r="1.9" fill="#1e2a1a"/>',
  papagaio:
    '<ellipse cx="30" cy="34" rx="15" ry="17" fill="#3f9e4d"/><path d="M18 26 C10 36 12 48 20 54 C24 44 24 34 18 26" fill="#2e7d3a"/><circle cx="42" cy="18" r="9" fill="#57b864"/><path d="M49 15 C57 14 59 21 53 26 C50 22 48 19 49 15" fill="#e8d8c8"/><path d="M22 48 L14 62 L26 56 L30 63 L32 50" fill="#2e6db0"/><circle cx="44" cy="16" r="2" fill="#14240f"/>',
  cobra:
    '<path d="M8 50 C20 38 34 52 44 40 C50 33 46 24 54 20" stroke="#5d7a3a" stroke-width="9" fill="none"/><path d="M14 46 q6 -6 12 0 M30 47 q6 -6 12 0" stroke="#3e5526" stroke-width="3.4" fill="none"/><ellipse cx="56" cy="19" rx="7" ry="5" fill="#6e8a44"/><path d="M62 19 l7 -3 M62 19 l7 3" stroke="#c93a3a" stroke-width="2.4"/><circle cx="58" cy="17" r="1.8" fill="#1e2a10"/>',
  macaco:
    '<ellipse cx="30" cy="38" rx="16" ry="14" fill="#7a5a3e"/><circle cx="47" cy="26" r="11" fill="#8a6a4a"/><ellipse cx="49" cy="29" rx="7" ry="6" fill="#d8b896"/><circle cx="37" cy="24" r="5" fill="#8a6a4a"/><path d="M15 32 C5 28 3 16 10 10" stroke="#7a5a3e" stroke-width="5" fill="none"/><path d="M20 50 L16 60 M38 50 L42 60" stroke="#6e4c30" stroke-width="6"/><circle cx="46" cy="24" r="1.8" fill="#2e1c10"/><circle cx="53" cy="24" r="1.8" fill="#2e1c10"/>',
  boi:
    '<ellipse cx="28" cy="36" rx="19" ry="13" fill="#8a6a52"/><circle cx="49" cy="30" r="10" fill="#9a7a5e"/><path d="M41 22 C36 13 28 11 24 16 M55 21 C57 12 52 7 46 9" stroke="#e8dcc0" stroke-width="4" fill="none"/><ellipse cx="56" cy="36" rx="5" ry="6" fill="#c9a88a"/><path d="M18 48 L17 59 M38 48 L39 59" stroke="#7a5c44" stroke-width="6"/><circle cx="51" cy="27" r="1.9" fill="#2e1c10"/>',

  // --- Ferramentas -----------------------------------------------------
  machado:
    '<path d="M22 58 L39 15" stroke="#7a5230" stroke-width="7"/><path d="M33 6 L57 12 L52 30 L35 25 Z" fill="#8d8578"/><path d="M33 6 L45 17 L35 25 Z" fill="#a79c8c"/><path d="M34 24 l7 3" stroke="#c2a878" stroke-width="4"/>',
  machado_grande:
    '<path d="M18 60 L38 12" stroke="#6e4c28" stroke-width="9"/><path d="M31 2 L60 9 L54 32 L33 26 Z" fill="#7e7668"/><path d="M31 2 L46 15 L33 26 Z" fill="#a79c8c"/><path d="M33 25 l8 3 M31 31 l8 3" stroke="#b08c54" stroke-width="4.4"/>',
  adaga:
    '<path d="M15 53 L31 37" stroke="#7a5230" stroke-width="8"/><path d="M31 37 L55 9 L51 35 L38 42 Z" fill="#8d8578"/><path d="M38 36 L51 16" stroke="#a79c8c" stroke-width="2.6"/><path d="M28 40 l6 6" stroke="#c2a878" stroke-width="4"/>',
  faca:
    '<path d="M14 53 L30 37" stroke="#7a5230" stroke-width="8"/><path d="M30 37 L52 15 L49 37 L36 43 Z" fill="#f2c9b8"/><path d="M36 38 L48 22 M33 41 L44 27" stroke="#d99a82" stroke-width="2.4"/><path d="M27 40 l6 6" stroke="#c2a878" stroke-width="4"/>',
  faca_pedra:
    '<path d="M14 53 L30 37" stroke="#7a5230" stroke-width="8"/><path d="M30 37 L52 15 L49 37 L36 43 Z" fill="#8d8578"/><path d="M37 36 L48 20" stroke="#a79c8c" stroke-width="2.6"/>',
  espada:
    '<path d="M11 56 L25 42" stroke="#7a5230" stroke-width="8"/><path d="M21 47 L38 30" stroke="#b08c54" stroke-width="5"/><path d="M30 38 L58 5 L54 33 L40 44 Z" fill="#8d8578"/><path d="M39 36 L54 13" stroke="#a79c8c" stroke-width="2.6"/>',
  lanca:
    '<path d="M13 59 L43 21" stroke="#7a5230" stroke-width="6"/><path d="M43 21 L55 5 L51 25 Z" fill="#8d8578"/><path d="M39 27 l7 4 M36 31 l7 4" stroke="#c2a878" stroke-width="3.6"/>',
  lanca_longa:
    '<path d="M8 61 L46 18" stroke="#6e4c28" stroke-width="6"/><path d="M46 18 L59 2 L55 23 Z" fill="#7e7668"/><path d="M42 24 l7 4 M38 28 l7 4 M34 32 l7 4" stroke="#b08c54" stroke-width="3.6"/>',
  picareta:
    '<path d="M24 59 L37 19" stroke="#7a5230" stroke-width="7"/><path d="M37 19 C25 7 12 9 6 20 C15 15 26 15 34 23 Z" fill="#8d8578"/><path d="M37 19 C45 10 54 9 59 15 C51 14 43 16 38 23 Z" fill="#7e7668"/>',
  picareta_reforcada:
    '<path d="M22 60 L37 18" stroke="#6e4c28" stroke-width="8"/><path d="M37 18 C23 4 8 7 3 20 C13 14 26 14 34 23 Z" fill="#7e7668"/><path d="M37 18 C46 7 57 6 62 13 C53 12 44 15 38 23 Z" fill="#6e675c"/><path d="M33 26 l8 3" stroke="#b08c54" stroke-width="4.4"/>',
  martelo:
    '<path d="M22 59 L37 27" stroke="#7a5230" stroke-width="7"/><path d="M18 11 L54 15 L51 31 L20 28 Z" fill="#8d8578"/><path d="M18 11 L36 20 L20 28 Z" fill="#a79c8c"/><path d="M34 30 l7 3" stroke="#c2a878" stroke-width="4"/>',
  martelo_pedra:
    '<path d="M20 60 L36 28" stroke="#6e4c28" stroke-width="8"/><path d="M13 6 L57 11 L53 33 L16 30 Z" fill="#7e7668"/><path d="M13 6 L35 18 L16 30 Z" fill="#a79c8c"/><path d="M33 32 l8 3 M31 38 l8 3" stroke="#b08c54" stroke-width="4.4"/>',
  pa:
    '<path d="M26 58 L38 24" stroke="#7a5230" stroke-width="7"/><path d="M30 8 L50 8 L52 26 C52 36 30 36 30 26 Z" fill="#8d8578"/><path d="M33 12 L47 12" stroke="#a79c8c" stroke-width="3.4"/><path d="M35 30 l7 3" stroke="#c2a878" stroke-width="4"/>',

  tocha:
    '<path d="M26 60 L36 30" stroke="#7a5230" stroke-width="7"/><path d="M32 4 C24 15 22 22 28 29 C25 22 33 17 32 4 C40 14 42 22 36 29 C40 22 35 14 32 4 Z" fill="#e87a2e"/><path d="M32 16 C29 21 29 25 32 28 C35 25 35 20 32 16 Z" fill="#f4c46a"/><path d="M30 33 l7 2 M29 38 l7 2" stroke="#c2a878" stroke-width="3.6"/>',
  lampiao:
    '<path d="M24 18 C24 8 40 8 40 18" stroke="#7a5230" stroke-width="4.4" fill="none"/><path d="M18 22 L46 22 L42 50 L22 50 Z" fill="#8a6a44"/><path d="M24 27 L40 27 L38 45 L26 45 Z" fill="#3d2c1c"/><path d="M32 30 C28 35 28 40 32 43 C36 40 36 35 32 30 Z" fill="#f4c46a"/><path d="M16 54 L48 54" stroke="#8d8578" stroke-width="6"/>',
  vara_pesca:
    '<path d="M10 60 C24 38 40 20 56 8" stroke="#7a5230" stroke-width="5" fill="none"/><path d="M56 8 L56 34" stroke="#d8e2ea" stroke-width="2.4"/><circle cx="56" cy="30" r="4" fill="#c93b2e"/><path d="M56 38 q-5 6 2 9" stroke="#aab4bc" stroke-width="3" fill="none"/><path d="M14 54 q10 -4 20 0 M10 60 q12 -4 24 0" stroke="#5aa7c9" stroke-width="3.4" fill="none"/>',
  barco:
    '<path d="M6 40 L58 40 L50 54 L14 54 Z" fill="#8a6238"/><path d="M10 40 L54 40 M14 47 L50 47" stroke="#6e4c28" stroke-width="3"/><path d="M20 40 L24 26 M44 40 L40 26" stroke="#7a5230" stroke-width="4.4"/><path d="M24 26 L40 26" stroke="#c2a878" stroke-width="3.6"/><path d="M6 60 q8 -4 16 0 q8 4 16 0 q8 -4 16 0" stroke="#5aa7c9" stroke-width="3.4" fill="none"/>',
  espeto:
    '<path d="M10 58 L50 14" stroke="#5d7a38" stroke-width="5.4"/><path d="M50 14 L57 5 L53 18 Z" fill="#d8e6b8"/><path d="M34 38 C31 29 39 23 46 26 C53 29 54 37 49 42 C44 47 36 46 34 38 Z" fill="#c9574a"/><path d="M18 50 q-9 0 -11 -9 q9 1 12 6 Z" fill="#7fae4e"/>',

  papel:
    '<path d="M16 6 L44 6 L54 16 L54 58 L16 58 Z" fill="#f4ead2"/><path d="M44 6 L44 16 L54 16" fill="#ddcda6"/><path d="M22 24 L48 24 M22 32 L48 32 M22 40 L40 40" stroke="#b3a37e" stroke-width="2.6"/>',
  caderno:
    '<path d="M16 6 L50 6 L50 58 L16 58 Z" fill="#7a5a3d"/><path d="M22 6 L22 58" stroke="#5d4326" stroke-width="4"/><path d="M28 14 L46 14 L46 50 L28 50 Z" fill="#f4ead2"/><path d="M32 22 L42 22 M32 29 L42 29 M32 36 L39 36" stroke="#8a7a52" stroke-width="2.4"/><path d="M16 18 L22 18 M16 32 L22 32 M16 46 L22 46" stroke="#c2a878" stroke-width="3.4"/>',
  folha_projeto:
    '<path d="M10 8 L54 8 L54 56 L10 56 Z" fill="#efe3c2"/><path d="M16 44 L30 20 L38 34 L44 26 L50 44" stroke="#7a5a30" stroke-width="2.8" fill="none"/><path d="M16 50 L50 50 M22 14 L42 14" stroke="#b3a37e" stroke-width="2.4"/><circle cx="44" cy="16" r="3" fill="none" stroke="#7a5a30" stroke-width="2.2"/>',
  prensa_papel:
    '<path d="M12 18 L52 18 L52 26 L12 26 Z" fill="#b0824e"/><path d="M12 42 L52 42 L52 50 L12 50 Z" fill="#8a6238"/><path d="M18 26 L18 42 M46 26 L46 42" stroke="#6e4c28" stroke-width="6"/><path d="M20 34 L44 34 L44 39 L20 39 Z" fill="#f4ead2"/><path d="M24 8 L40 8 L44 18 L20 18 Z" fill="#8d8578"/>',
  jangada:
    '<path d="M6 48 L58 48 L52 58 L12 58 Z" fill="#8a6238"/><path d="M32 48 L32 10" stroke="#7a5230" stroke-width="4.4"/><path d="M34 12 L52 38 L34 38 Z" fill="#efe3c2"/><path d="M30 16 L16 38 L30 38 Z" fill="#ddcda6"/><path d="M6 62 q8 -4 16 0 q8 4 16 0 q8 -4 16 0" stroke="#5aa7c9" stroke-width="3.2" fill="none"/>',
  barco_motor:
    '<path d="M4 42 L60 42 L52 56 L12 56 Z" fill="#7a5230"/><path d="M14 42 L14 30 L34 30 L34 42" fill="#b0824e"/><path d="M42 42 L42 24 L52 24 L52 42" fill="#8d8578"/><path d="M47 24 L47 14" stroke="#5d5348" stroke-width="5"/><circle cx="47" cy="10" r="5" fill="#c9c2b4" opacity=".8"/><path d="M4 62 q8 -4 16 0 q8 4 16 0 q8 -4 16 0" stroke="#5aa7c9" stroke-width="3.2" fill="none"/>',
  navio:
    '<path d="M3 44 L61 44 L54 57 L10 57 Z" fill="#6e4c28"/><path d="M14 44 L14 32 L30 32 L30 44" fill="#d9b98c"/><path d="M38 44 L38 16" stroke="#654626" stroke-width="4.4"/><path d="M38 18 L54 34 L38 34 Z" fill="#3a6e8a"/><path d="M46 44 L46 28 L54 28 L54 44" fill="#9aa4ac"/><path d="M3 62 q8 -4 16 0 q8 4 16 0 q8 -4 16 0" stroke="#5aa7c9" stroke-width="3.2" fill="none"/>',
  torre_vigia:
    '<path d="M18 62 L26 24 M46 62 L38 24 M22 44 L42 44 M24 34 L40 34" stroke="#7a5230" stroke-width="5"/><path d="M14 24 L50 24 L46 14 L18 14 Z" fill="#a97c4c"/><path d="M12 14 L32 3 L52 14 Z" fill="#557f3a"/><path d="M28 62 L32 44 L36 62 M29 52 L35 52" stroke="#a97c4c" stroke-width="3.4" fill="none"/>',
  resina:
    '<path d="M32 6 C32 6 15 28 15 41 A17 15 0 0 0 49 41 C49 28 32 6 32 6 Z" fill="#d88a2e"/><ellipse cx="25" cy="40" rx="4.6" ry="7" fill="#f0b45e"/><path d="M20 52 q12 6 24 0" stroke="#8a5a1e" stroke-width="3.4" fill="none"/>',
  destilador:
    '<path d="M14 58 L22 34 M50 58 L42 34" stroke="#7a5230" stroke-width="5"/><path d="M18 34 L46 34 L42 20 L22 20 Z" fill="#9aa4ac"/><path d="M32 20 L32 12 C32 7 40 7 43 11 L48 18" stroke="#7e8a94" stroke-width="4.4" fill="none"/><path d="M48 18 L48 30" stroke="#7e8a94" stroke-width="4"/><path d="M42 46 L54 46 L52 58 L44 58 Z" fill="#b8452e"/><path d="M24 44 C20 50 26 52 24 58 M34 44 C30 50 36 52 34 58" stroke="#e87a2e" stroke-width="3.6" fill="none"/><circle cx="28" cy="27" r="2.6" fill="#f0b45e"/><circle cx="37" cy="25" r="2" fill="#f0b45e"/>',
  recipiente:
    '<path d="M20 22 L44 22 L47 56 L17 56 Z" fill="#9aa4ac"/><path d="M20 22 L44 22 L45 30 L19 30 Z" fill="#7e8a94"/><path d="M26 22 C26 13 38 13 38 22" stroke="#5d6a72" stroke-width="4.4" fill="none"/><path d="M24 40 L40 40" stroke="#c7d0d8" stroke-width="3.4"/>',
  combustivel:
    '<path d="M20 22 L44 22 L47 56 L17 56 Z" fill="#b8452e"/><path d="M20 22 L44 22 L45 30 L19 30 Z" fill="#93371f"/><path d="M26 22 C26 13 38 13 38 22" stroke="#5d6a72" stroke-width="4.4" fill="none"/><path d="M32 36 C27 42 27 47 32 50 C37 47 37 42 32 36 Z" fill="#f4c46a"/><path d="M32 42 C30 45 30 47 32 49 C34 47 34 45 32 42 Z" fill="#e87a2e"/>',
  espada_longa:
    '<path d="M9 58 L23 44" stroke="#7a5230" stroke-width="8"/><path d="M18 49 L36 31" stroke="#b08c54" stroke-width="5"/><path d="M29 39 L60 3 L56 32 L40 45 Z" fill="#8d8578"/><path d="M39 37 L55 11" stroke="#a79c8c" stroke-width="2.6"/>',

  // --- Interface -------------------------------------------------------
  livro:
    '<path d="M14 8 L46 8 C50 8 52 11 52 15 L52 54 L20 54 C15 54 12 51 12 46 Z" fill="#7a4a30"/><path d="M18 14 L46 14 L46 48 L20 48 C17 48 16 46 16 43 Z" fill="#efe3c2"/><path d="M22 22 L42 22 M22 29 L42 29 M22 36 L36 36" stroke="#8a7a52" stroke-width="2.6"/><path d="M12 46 L12 12" stroke="#5d3822" stroke-width="4"/>',
  pagina:
    '<path d="M16 6 L44 6 L54 16 L54 58 L16 58 Z" fill="#efe3c2"/><path d="M44 6 L44 16 L54 16" fill="#d9c99a"/><path d="M22 24 L48 24 M22 32 L48 32 M22 40 L40 40" stroke="#8a7a52" stroke-width="2.6"/>',
  mochila:
    '<path d="M18 20 C18 12 46 12 46 20 L48 54 C48 58 16 58 16 54 Z" fill="#6a7a4a"/><path d="M18 26 L46 26" stroke="#4c5a34" stroke-width="4"/><path d="M24 38 L40 38 L41 52 L23 52 Z" fill="#7d8f58"/><path d="M26 14 C26 8 38 8 38 14" stroke="#4c5a34" stroke-width="4" fill="none"/>',
  cesta:
    '<path d="M10 26 L54 26 L48 54 L16 54 Z" fill="#b0824e"/><path d="M18 26 C22 12 42 12 46 26" stroke="#8a6238" stroke-width="4.4" fill="none"/><path d="M13 36 L51 36 M15 46 L49 46 M24 26 L22 54 M40 26 L42 54" stroke="#8a6238" stroke-width="2.6"/>',
  diario:
    '<path d="M16 6 L50 6 L50 58 L16 58 Z" fill="#5d6e8a"/><path d="M22 6 L22 58" stroke="#42526a" stroke-width="4"/><path d="M29 18 L44 18 M29 26 L44 26 M29 34 L38 34" stroke="#dfe8f2" stroke-width="2.6"/>',
  arvore:
    '<path d="M29 58 L31 38 L34 38 L36 58 Z" fill="#7a5230"/><circle cx="32" cy="24" r="17" fill="#5d8a3d"/><circle cx="19" cy="33" r="11" fill="#6fae4e"/><circle cx="45" cy="33" r="11" fill="#4c7a38"/>',
  alerta:
    '<path d="M32 8 L58 54 L6 54 Z" fill="#e8a33d"/><path d="M32 24 L32 40" stroke="#5d4326" stroke-width="5"/><circle cx="32" cy="48" r="3" fill="#5d4326"/>',
  quebra:
    '<path d="M36 4 L18 34 L30 34 L24 60 L48 26 L35 26 Z" fill="#e8c33d" stroke="#b08c1e" stroke-width="2.4"/>',
  gota:
    '<path d="M32 5 C32 5 13 29 13 41 A19 17 0 0 0 51 41 C51 29 32 5 32 5 Z" fill="#5aa7c9"/><ellipse cx="24" cy="40" rx="5" ry="8" fill="#8fc6de"/>',
  bussola:
    '<circle cx="32" cy="32" r="24" fill="none" stroke="#c9a86a" stroke-width="3.4"/><path d="M32 12 L37 32 L32 52 L27 32 Z" fill="#c9a86a"/><path d="M12 32 L32 27 L52 32 L32 37 Z" fill="#a98c5a"/>',
  seta:
    '<path d="M10 26 L38 26 L38 14 L58 32 L38 50 L38 38 L10 38 Z" fill="#8a6a3d"/>',
  fome_sede:
    '<circle cx="23" cy="39" r="14" fill="#c93b2e"/><path d="M23 26 C23 20 26 16 31 14" stroke="#7a5230" stroke-width="3.6" fill="none"/><path d="M45 8 C45 8 34 24 34 32 A11 10 0 0 0 56 32 C56 24 45 8 45 8 Z" fill="#5aa7c9"/>',
  aparato:
    '<path d="M12 58 L24 18 M52 58 L40 18 M18 40 L46 40 M21 29 L43 29" stroke="#7a5230" stroke-width="5"/><circle cx="32" cy="16" r="8" fill="none" stroke="#8d8578" stroke-width="4"/><path d="M32 24 L32 42" stroke="#c2a878" stroke-width="3.4"/><path d="M8 12 L32 4 L56 12" stroke="#557f3a" stroke-width="5" fill="none"/>',
  mao:
    '<path d="M22 58 L22 34 C22 30 17 29 15 33 L13 40 C12 46 16 58 24 58 L42 58 C50 58 54 50 54 42 L54 24 C54 20 48 19 47 24 L47 16 C47 12 41 11 40 16 L40 13 C40 9 34 8 33 13 L33 15 C33 11 27 10 26 15 L24 28" fill="#d9a066" stroke="#a9763f" stroke-width="2.6"/>',
  opcoes:
    '<path d="M32 7 L37 15 L47 11 L48 22 L58 25 L54 34 L60 42 L51 47 L50 58 L40 55 L34 63 L27 56 L17 59 L16 48 L6 45 L11 36 L5 28 L15 24 L16 13 L26 16 Z" fill="#d8e2ea"/><circle cx="32" cy="35" r="11" fill="#42566a"/><circle cx="32" cy="35" r="5" fill="#ffd97a"/>',
};

/** Chaves com desenho próprio (para o teste conferir cobertura). */
export const ICON_KEYS = Object.keys(PATHS);

/**
 * SVG do ícone pela chave (id do item, tipo da ferramenta ou símbolo
 * da interface). Chave desconhecida cai numa pedra genérica — nunca
 * célula em branco.
 */
export function iconSvg(key: string, size = 34): string {
  const inner = PATHS[key] ?? PATHS.pedra;
  return (
    `<svg class="ui-icon" viewBox="0 0 64 64" width="${size}" height="${size}" ` +
    `aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`
  );
}
