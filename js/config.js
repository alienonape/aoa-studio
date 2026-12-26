// AoA Studio — static configuration.
// NOTE: S3 links are fine inside this private dev code, but don't show them in public posts.
export const S3 = 'https://alienonape.s3.us-east-2.amazonaws.com';
// Optional same-origin fallback: vercel.json rewrites /s3/* to the bucket, tools/dev_server.py does the same locally.
// Only used if a direct S3 fetch fails (S3 currently sends CORS *), or when forced with ?proxy=1.
export const PROXY = '/s3';
export const PFP_CID = 'bafybeihiyxaitaqzyskyamgwvh2muftcfsy64kmgke3drqj2k7bttongn4';
export const PFP_URL = (id) => `https://gateway.pinata.cloud/ipfs/${PFP_CID}/${id}.webp`;
export const META_URL = (id) => `${S3}/metadata/${id}`;   // no .json suffix
export const MML_URL = (id) => `${S3}/Mml/${id}.mml`;
// GOchain (re-rigged chain + separate card GLB, with a swappable card picture: js/gochain.js). The chain slot's
// 'GOchain.glb' option resolves to these two files. Where they are served from is set ONCE in index.html:
// <meta name="aoa-gochain-base" content="./assets/gochain/">  (this deploy's static assets). For production on the
// bucket set it to 'https://alienonape.s3.us-east-2.amazonaws.com/Glb/' after uploading both files there.
const GC_BASE = (typeof document !== 'undefined' && document.querySelector('meta[name="aoa-gochain-base"]')?.content) || './assets/gochain/';
export const GOCHAIN = {
  slotFile: 'GOchain.glb',                       // the SLOTS.chain option id (kept so links like ?chain=GOchain.glb keep working)
  base: new URL(GC_BASE, typeof location !== 'undefined' ? location.href : 'https://localhost/').href,
  chain: 'GOchain_chain.glb', card: 'GOchain_card.glb',
  baycChain: 'GOchain_chain_bayc.glb', baycCard: 'GOchain_card_bayc.glb',
};
export const GOCHAIN_URL = (f) => GOCHAIN.base + encodeURIComponent(f).replace(/%20/g, '+');
// [2026-11-13] local site paths (BAYC fren bodies under ./assets/frens/<key>/) are used as-is
export const GLB_URL = (file) => (file === GOCHAIN.slotFile ? GOCHAIN_URL(GOCHAIN.chain) : /^(\.\/|\/|https?:)/.test(file) ? file : `${S3}/Glb/${encodeURIComponent(file).replace(/%20/g, '+')}`);
export const ID_MIN = 0, ID_MAX = 3333;          // metadata 1..3333; MML also has 0 (chrome alien 1/1)

// [2026-11-13] BAYC FRENS: Bored Apes that can be loaded as the PERFORMER (every pose / emote / fren, same as any alien) by
// typing their number in the token box. Adding a future ape = ONE entry here (+ its GLB / PFP files):
//   num   BAYC token id (what people type)        key   short id (?coll=bayc&id=<num> in links; asset folder)
//   name  display name                          glb   ONE merged GLB on the shared 89-bone rig (body + every trait part, one skeleton)
//   pfp   2D PFP (local copy)                   bg    token background (sampled from the PFP)
//   traits  shown like alien traits             x     owner's X handle (credit only)
// Shared numbers: if <num> is ALSO a real alien (ID_MIN..ID_MAX), the token box shows a small chooser (Alien #n / <name> BAYC #n)
// in the header instead of guessing; outside the alien range the ape loads directly. Other BAYC numbers are 'not available yet'.
export const BAYC_FRENS = [
  { num: 5813, key: 'tclaws', name: 'Tclaws', x: 'TeviLawson13',
    glb: './assets/frens/tclaws/bayc5813_tclaws.glb', pfp: './assets/frens/tclaws/bayc5813_pfp.webp',
    bg: { key: 'bayc-new-punk-blue', name: 'New Punk Blue', inner: '#4a7e98', outer: '#1d3a4a' },
    traits: [['Fur', 'Death Bot'], ['Clothes', 'Wool Turtleneck'], ['Mouth', 'Bored Cigarette'], ['Earring', 'Silver Hoop'], ['Eyes', 'Closed'], ['Background', 'New Punk Blue']] },
];
export const baycFren = (n) => BAYC_FRENS.find((f) => f.num === Number(n)) || null;
export const isAlienId = (n) => Number.isInteger(n) && n >= ID_MIN && n <= ID_MAX;
// Official BAYC range (token 0 through 9999). Per-token GLBs load same-origin via /bayc-glb/:id
// (Vercel rewrite / local preview proxy → public GCS). Tclaws (#5813) still uses the local merged fren GLB.
export const BAYC_SUPPLY = 10000;
export const isBaycId = (n) => Number.isInteger(n) && n >= 0 && n < BAYC_SUPPLY;
export const BAYC_GLB_URL = (id) => `./bayc-glb/${Number(id)}`;
export const BAYC_TRAITS_URL = './assets/frens/bayc/traits.json';
// [2026-12-04] generic apes: the OFFICIAL 2D BAYC art. pfp.json = token id → image CID, read from the official BAYC metadata
// (ipfs://QmeSjSinHpPnmXmspMjwiXyN6zS4E9zccariGR3jxcaWtq/<id>, all 10,000), served by a CORS-enabled IPFS gateway.
export const BAYC_PFP_INDEX_URL = './assets/frens/bayc/pfp.json';
export const BAYC_IPFS = (cid) => `https://ipfs.filebase.io/ipfs/${cid}`;
// Token background for generic apes, keyed by the official Background trait (all 8 values). inner = the flat colour sampled
// from the official PNGs (4 apes per value, all identical); outer = inner × 0.39 (Tclaws' approved gradient convention).
// New Punk Blue keeps Tclaws' approved pair so every NPB ape matches him.
const _baycBg = (key, name, hex) => { const o = '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.39).toString(16).padStart(2, '0')).join('');
  return { key: 'bayc-' + key, name, inner: hex, outer: o }; };
export const BAYC_BACKGROUNDS = {
  'Aquamarine': _baycBg('aquamarine', 'Aquamarine', '#17e6b7'),
  'Army Green': _baycBg('army-green', 'Army Green', '#717234'),
  'Blue': _baycBg('blue', 'Blue', '#a2e5f4'),
  'Gray': _baycBg('gray', 'Gray', '#cccdce'),
  'New Punk Blue': { key: 'bayc-new-punk-blue', name: 'New Punk Blue', inner: '#4a7e98', outer: '#1d3a4a' },
  'Orange': _baycBg('orange', 'Orange', '#ef972c'),
  'Purple': _baycBg('purple', 'Purple', '#6f5d70'),
  'Yellow': _baycBg('yellow', 'Yellow', '#e4e4a8'),
};
export const baycBackground = (v) => BAYC_BACKGROUNDS[String(v || '').trim()] || null;

// [2026-12-18] BOTB (Bears On The Block, Ethereum 0x02aa731631c6d7f8241d74f906f5b51724ab98f8): same performer flow as BAYC.
//   [GB-72] the whole collection loads from BOTB's on-chain metadata (tokenURI = BOTB_META_BASE + id, Arweave, CORS *):
//   metadata.mml -> <m-character src="http://arweave.net/<glb hash>"> = the rigged bear GLB (Otherside UE rig, 81 bones: no middle-finger bones).
//   Token ids 0-9999 (all 10,000 have metadata + MML GLB). #1483 keeps its bundled GLB / PFP so it stays fast.
export const BOTB_TOKENS = [
  { id: 1483, glb: './assets/frens/botb/botb1483.glb', pfp: './assets/frens/botb/botb1483_pfp.webp',
    bg: { key: 'botb-grass-green', name: 'Grass Green', inner: '#7faf5d', outer: '#324424' },
    traits: [['Background', 'Grass Green'], ['Fur', 'Lava'], ['Mouth', 'Painful'], ['Eyes', 'Round Glasses'], ['Clothes', 'Gym'], ['Hat', 'Elvis']] },
];
export const BOTB_DEFAULT = 1483;
export const botbToken = (n) => BOTB_TOKENS.find((t) => t.id === Number(n)) || null;
export const BOTB_MIN = 0, BOTB_MAX = 9999;
export const isBotbId = (n) => Number.isInteger(n) && n >= BOTB_MIN && n <= BOTB_MAX;
export const BOTB_META_BASE = 'https://arweave.net/9sLIl6-QDRhYJgyGEUF4UFQclAgSNROrz8WqHEFaPCE/';
export const BOTB_MML_BASE = 'https://arweave.net/RXHMyzEVlbcFoTTwhMz5gs2i4Go_EvEZ_OekFub662U/';
export const BOTB_ARWEAVE = 'https://arweave.net/';
// Token-background colours sampled from the official BOTB 2D PFPs (corner pixels); outer = the Grass Green inner/outer ratio of #1483.
export const BOTB_BACKGROUNDS = {
  'Orange': { key: 'botb-orange', name: 'Orange', inner: '#e09a7e', outer: '#583c31' },
  'Light Blue': { key: 'botb-light-blue', name: 'Light Blue', inner: '#98cdd2', outer: '#3c5051' },
  'Grass Green': { key: 'botb-grass-green', name: 'Grass Green', inner: '#7faf5d', outer: '#324424' },
  'Purple': { key: 'botb-purple', name: 'Purple', inner: '#c1b0c9', outer: '#4c444e' },
  'Green': { key: 'botb-green', name: 'Green', inner: '#a9bc93', outer: '#434939' },
  'Yellow': { key: 'botb-yellow', name: 'Yellow', inner: '#d2d098', outer: '#53513b' },
  'Brown': { key: 'botb-brown', name: 'Brown', inner: '#a0918b', outer: '#3f3836' },
  'Grey': { key: 'botb-grey', name: 'Grey', inner: '#7d7e7d', outer: '#313130' },
  'Red': { key: 'botb-red', name: 'Red', inner: '#ae6f6f', outer: '#452b2b' },
  'Blue': { key: 'botb-blue', name: 'Blue', inner: '#80a8b4', outer: '#324146' },
};
export const botbBackground = (v) => BOTB_BACKGROUNDS[String(v || '').trim()] || BOTB_BACKGROUNDS['Grass Green'];

// The token PFP backgrounds are radial gradients keyed by the `background` trait.
// These 4 codes are every value in the collection (all 3,333 metadata files scanned 2026-10-08: bx#40 1249, px#30 911,
// 0x#20 820, rx#40 353); colours sampled from the 2D PFPs. Lookup is trim/case-insensitive and also accepts the
// colour names below; any other value falls back to sampling the token's PFP (see tokenBackground() in main.js).
export const TRAIT_BACKGROUNDS = {
  '0x#20': { name: 'Orange',  inner: '#ff6a33', outer: '#ff4200' },
  'rx#40': { name: 'Crimson', inner: '#8c062d', outer: '#2e020f' },
  'bx#40': { name: 'Black',   inner: '#363636', outer: '#111111' },
  'px#30': { name: 'Magenta', inner: '#f53afb', outer: '#e800f0' },
};
const BG_ALIASES = { orange: '0x#20', crimson: 'rx#40', red: 'rx#40', black: 'bx#40', charcoal: 'bx#40', gray: 'bx#40', grey: 'bx#40', magenta: 'px#30', pink: 'px#30', purple: 'px#30' };
export function traitBackground(value) {
  const v = String(value || '').trim().toLowerCase().replace(/\s+/g, '');
  if (!v) return null;
  const key = Object.keys(TRAIT_BACKGROUNDS).find((k) => k.toLowerCase() === v) || BG_ALIASES[v];
  return key ? { key, ...TRAIT_BACKGROUNDS[key] } : null;
}
export const DEFAULT_BG = { key: 'bx#40', ...TRAIT_BACKGROUNDS['bx#40'] };

// Wardrobe slots. Every AoA GLB is skinned to the same 89-bone Otherside/UE-mannequin rig,
// so any part can be re-bound to any body skeleton by bone name.
export const SLOTS = {
  skin: {
    label: 'Skin', mmlClass: null, removable: false,
    // Only the 1/1 showcase skins are swappable; "Original" restores the token's own skin.
    options: [
      ['1of1 Teal', 'teal.glb'], ['Galaxy', 'galaxyandeyes.glb'], ['Lava', 'lavaandeyes.glb'],
    ],
  },
  chain: {
    label: 'Chain', mmlClass: 'chains', removable: true,
    options: [
      ['GOchain', 'GOchain.glb'], ['Rose gold', 'Rose gold.glb'], ['White gold', 'white gold.glb'],
      ['Black diamond', 'Black diamond.glb'], ['Gold', 'Gold.glb'],
    ],
  },
  headwear: {
    label: 'Headwear', mmlClass: 'headwear', removable: true,
    options: [
      ['Blue bandana', 'blue bandana.glb'], ['Red bandana', 'red bandana.glb'], ['Orange bandana', 'orange bandana.glb'],
      ['Pink bandana', 'pink bandana.glb'], ['Buckle hat', 'buckle hat.glb'],
    ],
  },
  eyes: {
    label: 'Eyes', mmlClass: 'eyes', removable: true,
    options: [
      ['Normal', 'normal.glb'], ['Red laser', 'red laser.glb'], ['Gold glow', 'gold glow.glb'],
      ['Laser aqua', 'laser aqua.glb'], ['Green beam', 'green beam.glb'],
    ],
  },
};

// Eyes auto-paired when the skin changes (files from the bucket's Glb/ listing). null = no eyes part.
// galaxyandeyes/lavaandeyes ship their own skin-textured 'eyes' mesh, which is hidden while separate eyes are worn.
export const SKIN_EYES = {
  'teal.glb': 'red laser.glb',
  'galaxyandeyes.glb': 'green beam.glb',
  'lavaandeyes.glb': 'none',
};

// OPTIONAL Yuga/Otherside mocap idle for this exact rig, streamed at runtime from Yuga's own MML CDN (not bundled,
// not bundled). No licence metadata in the file; kept on the basis of the user's ODK access.
// Our own baked idle loop is the default.
export const YUGA_IDLE = 'https://mml.yuga.com/avatar-viewer/anim/stationaryIdle.glb';

// Social links (Game Locker left-edge column). Edit URLs/labels here; icons are inline simple-icons paths (CC0), no requests.
export const SOCIAL_LINKS = [
  { id: 'x', label: 'X (Twitter)', url: 'https://x.com/AlienOnApe' },
  { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/alienonape' },
  { id: 'youtube', label: 'YouTube', url: 'https://www.youtube.com/@alienonape' },
  { id: 'tiktok', label: 'TikTok', url: 'https://www.tiktok.com/@alienonape' },
  { id: 'opensea', label: 'OpenSea', url: 'https://opensea.io/collection/alienonape' },
  { id: 'chat', label: 'Holders Chat', url: 'https://x.com/i/chat/group_join/g2011502488713904262/8XR1lgR4AK', highlight: true },
];
export const SOCIAL_ICONS = {
  x: 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z',
  instagram: 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
  youtube: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
  tiktok: 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z',
  opensea: 'M12 0C5.374 0 0 5.374 0 12s5.374 12 12 12 12-5.374 12-12S18.629 0 12 0ZM5.92 12.403l.051-.081 3.123-4.884a.107.107 0 0 1 .187.014c.52 1.169.972 2.623.76 3.528-.088.372-.335.876-.614 1.342a2.405 2.405 0 0 1-.117.199.106.106 0 0 1-.09.045H6.013a.106.106 0 0 1-.091-.163zm13.914 1.68a.109.109 0 0 1-.065.101c-.243.103-1.07.485-1.414.962-.878 1.222-1.548 2.97-3.048 2.97H9.053a4.019 4.019 0 0 1-4.013-4.028v-.072c0-.058.048-.106.108-.106h3.485c.07 0 .12.063.115.132-.026.226.017.459.125.67.206.42.636.682 1.099.682h1.726v-1.347H9.99a.11.11 0 0 1-.089-.173l.063-.09c.16-.231.391-.586.621-.992.156-.274.308-.566.43-.86.024-.052.043-.107.065-.16.033-.094.067-.182.091-.269a4.57 4.57 0 0 0 .065-.223c.057-.25.081-.514.081-.787 0-.108-.004-.221-.014-.327-.005-.117-.02-.235-.034-.352a3.415 3.415 0 0 0-.048-.312 6.494 6.494 0 0 0-.098-.468l-.014-.06c-.03-.108-.056-.21-.09-.317a11.824 11.824 0 0 0-.328-.972 5.212 5.212 0 0 0-.142-.355c-.072-.178-.146-.339-.213-.49a3.564 3.564 0 0 1-.094-.197 4.658 4.658 0 0 0-.103-.213c-.024-.053-.053-.104-.072-.152l-.211-.388c-.029-.053.019-.118.077-.101l1.32.357h.01l.173.05.192.054.07.019v-.783c0-.379.302-.686.679-.686a.66.66 0 0 1 .477.202.69.69 0 0 1 .2.484V6.65l.141.039c.01.005.022.01.031.017.034.024.084.062.147.11.05.038.103.086.165.137a10.351 10.351 0 0 1 .574.504c.214.199.454.432.684.691.065.074.127.146.192.226.062.079.132.156.19.232.079.104.16.212.235.324.033.053.074.108.105.161.096.142.178.288.257.435.034.067.067.141.096.213.089.197.159.396.202.598a.65.65 0 0 1 .029.132v.01c.014.057.019.12.024.184a2.057 2.057 0 0 1-.106.874c-.031.084-.06.17-.098.254-.075.17-.161.343-.264.502-.034.06-.075.122-.113.182-.043.063-.089.123-.127.18a3.89 3.89 0 0 1-.173.221c-.053.072-.106.144-.166.209-.081.098-.16.19-.245.278-.048.058-.1.118-.156.17-.052.06-.108.113-.156.161-.084.084-.15.147-.208.202l-.137.122a.102.102 0 0 1-.072.03h-1.051v1.346h1.322c.295 0 .576-.104.804-.298.077-.067.415-.36.816-.802a.094.094 0 0 1 .05-.03l3.65-1.057a.108.108 0 0 1 .138.103z',
  chat: 'M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm3 6a1.5 1.5 0 1 0 0 .01zm5 0a1.5 1.5 0 1 0 0 .01zm5 0a1.5 1.5 0 1 0 0 .01z',
};

// GM mug prop for the GM Sip / GM Sleepy Idle poses (2.1x radioactive mug, origin at the handle grip), hosted on S3.
export const GM_MUG_URL = `${S3}/Glb/gm_mug.glb`;

// Holder lock (read-only): Alien on Ape ERC-721 on ApeChain. balanceOf(address) > 0 unlocks Epic/Legendary items and
// removes the export watermark. No transactions, no signatures, no chain switching; the RPC is queried with fetch.
export const HOLDER = {
  chainId: 33139,
  chainName: 'ApeChain',
  contract: '0xf32af230cb32db30e81dcc8fc88b88dbe989cae6',
  rpc: 'https://apechain.calderachain.xyz/http',
  lockedTiers: ['epic', 'legendary'],
  getUrl: 'https://opensea.io/collection/alienonape',
  storageKey: 'aoa.wallet',
};

// [2026-10-27] KEYMASTER: this one wallet unlocks EVERY token gate as if it held every gated token and collection
// (AoA Epic/Legendary tiers + locked scenes, export/recording watermark, MCV / Prime8s / Lil Mutants gates, whale rank gate).
// Compared case-insensitively (js/wallet.js). Connect button, chooser and modals are unchanged.
export const KEYMASTER = '0xf563fac20FE0f85E573fEFEe0013d5a2062A41d3'.toLowerCase();

// Per-item gates (read-only, same balanceOf check as HOLDER). Cosmo (Alien Frens) unlocks for Mars Cats Voyage holders:
// the original MarsCatsVoyage ERC-721 on Ethereum mainnet OR the MarsCatVoyage Shadows ERC-721 on ApeChain (either is enough).
// AoA holders do not unlock it by themselves; Chesp keeps the plain HOLDER (Epic tier) gate.
export const GATES = {
  mcv: {
    name: 'Mars Cats Voyage', short: 'MCV', emoji: '🐱🚀',
    contracts: [
      { chain: 'Ethereum', chainId: 1, contract: '0xdd467a6c8ae2b39825a452e06b4fa82f73d4253d', rpc: 'https://ethereum-rpc.publicnode.com' },
      { chain: 'ApeChain', chainId: 33139, contract: '0xca76944acbc4675f566d062d658bfadf6f469ca7', rpc: 'https://apechain.calderachain.xyz/http' },
    ],
    // OpenSea only (never Magic Eden): the Ethereum collection and the ApeChain Shadows collection
    buy: [{ label: 'Ethereum', url: 'https://opensea.io/collection/marscatsvoyage' }, { label: 'ApeChain', url: 'https://opensea.io/collection/marscatsvoyage-ape' }],
  },  // Prime8 Nana (Alien Frens) unlocks for Prime8s holders: the Prime8s (PRM8) ERC-721 on ApeChain (3,333 supply).
  prime8: {
    name: 'Prime8s', short: 'Prime8s', emoji: '🍌',
    contracts: [{ chain: 'ApeChain', chainId: 33139, contract: '0xf0de01e6f7d67f2e82e86913abca7c1bd062a774', rpc: 'https://apechain.calderachain.xyz/http' }],
    buy: [{ label: 'ApeChain', url: 'https://opensea.io/collection/prime8s-on-ape' }],
  },
  // Lil Mutant (Alien Frens) unlocks for Lil Mutants holders: EITHER contract is enough. Checked over RPC 2026-10-22:
  // 0x3b45…37ed has NO code on ApeChain; it is the original Lil Mutants ERC-721 'LMACEXPERIMENT' (LMAC) on Ethereum mainnet,
  // so it is read there. 0x3569…27b3 is 'Wrapped Lil Mutants' (WLM, ERC-721) on ApeChain.
  lilmutants: {
    name: 'Lil Mutants', short: 'Lil Mutants', emoji: '🧪',
    contracts: [
      { chain: 'Ethereum', chainId: 1, contract: '0x3b45542f6c97fe7f7aa3bb055c95e93b2c0437ed', rpc: 'https://ethereum-rpc.publicnode.com' },
      { chain: 'ApeChain', chainId: 33139, contract: '0x3569347d4186557c51ace5894bdd02366cf027b3', rpc: 'https://apechain.calderachain.xyz/http' },
    ],
    buy: [{ label: 'Ethereum', url: 'https://opensea.io/collection/lil-mutants' }, { label: 'ApeChain', url: 'https://opensea.io/collection/lil-mutants-apechain' }],
  },
  // [2026-12-04] BAKC dog (Alien Frens): Bored Ape Kennel Club holders. EITHER contract is enough (same address on both chains,
  // checked over RPC 2026-10-23): the original BoredApeKennelClub ERC-721 (Enumerable) on Ethereum mainnet, and the
  // 'Bored Ape Kennel Club Shadow' (Yuga NFT Shadow, not enumerable) on ApeChain. Holders pick from their own dogs (js/bakc.js).
  bakc: {
    name: 'Bored Ape Kennel Club', short: 'BAKC', emoji: '🐶',
    contracts: [
      { chain: 'Ethereum', chainId: 1, contract: '0xba30e5f9bb24caa003e9f2f0497ad287fdf95623', rpc: 'https://ethereum-rpc.publicnode.com' },
      { chain: 'ApeChain', chainId: 33139, contract: '0xba30e5f9bb24caa003e9f2f0497ad287fdf95623', rpc: 'https://apechain.calderachain.xyz/http' },
    ],
    buy: [{ label: 'Ethereum', url: 'https://opensea.io/collection/bored-ape-kennel-club' }],
  },
  // Fusion Dance (LEGENDARY emote): AoA whales only. A RANK gate: no contracts of its own, it reuses the HOLDER AoA balance
  // (the same balanceOf that drives the rank badge) against RANKS below: 'Whale' or higher (Whale 100+, Humpback 250+).
  // OR (2026-10-23) the wallet owns at least one Au-skin or Titanium-skin AoA (WHALE_TRAITS below; read with tokenOfOwnerByIndex).
  whale: { name: 'Alien on Ape whales', short: 'WHALES', emoji: '🐳', rank: 'Whale', traits: true, badge: 'WHALES 🐳', lockSub: 'Whale only · 100+ AoA or an Au/Ti alien', contracts: [], buy: [{ label: 'ApeChain', url: 'https://opensea.io/collection/alienonape' }] },
};

// Holder rank by how many AoA the connected wallet holds (balanceOf). Each entry: [minimum AoA, emoji, name]; highest first.
export const RANKS = [
  [250, '🐋', 'Humpback'],
  [100, '🐳', 'Whale'],
  [50, '🦈', 'Shark'],
  [20, '🐬', 'Dolphin'],
  [10, '🐟', 'Fish'],
  [5, '🐙', 'Octopus'],
  [2, '🦀', 'Crab'],
  [1, '🦐', 'Shrimp'],
  [0, '🪱', 'Plankton'],
];
export const rankMin = (name) => (RANKS.find((r) => r[2] === name) || [Infinity])[0];   // minimum AoA for a rank (rank gates)
export const rankFor = (n) => { const b = Math.max(0, Math.floor(Number(n) || 0)), r = RANKS.find(([min]) => b >= min) || RANKS[RANKS.length - 1]; return { emoji: r[1], name: r[2] }; };

// Trait whales: owning ANY of these AoA token IDs also counts as Whale (Fusion Dance) and drives the trait badge
// (Au = WHALE · GOLD, wins over Titanium = WHALE · TITANIUM). Fixed list baked from the collection metadata
// (moxclone/data/aoa_all.json, trait 'skin' = 'Au' / 'titanium'; Gold bling does NOT count), 2026-10-23: 79 Au + 125 Titanium.
export const WHALE_TRAITS = {
  au: new Set([74,116,141,201,266,277,288,367,452,523,609,640,666,776,826,834,902,966,979,981,990,1000,1064,1276,1322,1346,1367,1375,1398,1402,1425,1535,1540,1564,1715,1743,1855,1872,1893,1900,1918,1973,1989,2013,2045,2169,2173,2194,2231,2256,2262,2280,2337,2392,2439,2445,2499,2579,2580,2588,2589,2597,2640,2667,2691,2814,2875,2928,2931,2948,2963,2996,3036,3139,3167,3171,3196,3198,3237]),
  ti: new Set([82,95,102,111,135,139,154,166,167,204,221,344,397,408,423,481,525,536,538,578,587,603,631,664,674,697,756,758,805,807,881,886,904,914,917,936,1005,1015,1042,1066,1092,1140,1158,1249,1262,1264,1269,1288,1291,1332,1344,1424,1433,1443,1458,1469,1478,1480,1482,1546,1568,1603,1618,1694,1718,1721,1747,1764,1786,1827,1859,1860,1886,1896,1917,1942,1967,2027,2048,2049,2083,2096,2102,2104,2121,2142,2167,2182,2207,2241,2269,2272,2340,2363,2426,2438,2449,2503,2587,2594,2621,2704,2720,2756,2778,2781,2823,2836,2856,2877,2892,2914,3001,3020,3068,3077,3101,3130,3165,3169,3209,3230,3273,3311,3324]),
};

// [2026-12-04] BAKC dogs (Alien Frens): per-token MML (Mml/<id>.mml) + shared 33-bone rig trait GLBs (Glb/bakc+<type>+<value>.glb,
// idle_playful_v4 clip in every fur GLB) on the private AoA BAKC CDN (CloudFront aoa-bakc, alienonape.com only).
// Token ids 0..9999 (9,602 minted). Showcase dog = #652 (the owner-approved idle_playful_v4 reference dog, 2026-10-23).
export const BAKC = { cdn: 'https://d33mphn1t8yixd.cloudfront.net', supply: 10000, showcase: 652 };
