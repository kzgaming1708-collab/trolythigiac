// Hiểu câu nói tự nhiên của người dùng và quy về một ý định. Không phụ thuộc module khác.
export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

// Từ đệm bỏ đi khi tách tên đồ vật khỏi câu “tìm giúp tôi cái ghế”.
const FILLER = new Set(['tìm', 'giúp', 'giùm', 'dùm', 'hộ', 'tôi', 'mình', 'em', 'cho', 'xem', 'cái', 'con', 'chiếc', 'ở', 'đâu', 'rồi',
  'hãy', 'đi', 'nào', 'với', 'ơi', 'thử', 'là', 'của', 'tôi']);

function targetOf(raw) {
  return raw.toLowerCase().split(/\s+/).filter((w) => w && !FILLER.has(w)).join(' ').trim();
}

/**
 * Trả về { type, target? }.
 * type: sos | repeat | torch_on | torch_off | cancel | find | money | read | color | light | describe
 *       | help | speed | contrast | start | stop | unknown
 */
export function parseIntent(raw) {
  const n = norm(raw), tok = new Set(n.split(' '));
  const word = (...k) => k.some((x) => tok.has(x));
  const phrase = (...k) => k.some((x) => n.includes(x));

  if (phrase('khan cap', 'cuu toi', 'cuu voi', 'goi giup do')) return { type: 'sos' };
  if (phrase('khong sao', 'toi on', 'toi khoe', 'minh on')) return { type: 'safe' };
  if (phrase('gui vi tri', 'vi tri cua toi', 'dang o dau')) return { type: 'share' };
  if (phrase('nhac lai', 'noi lai', 'doc lai', 'lap lai')) return { type: 'repeat' };
  if (phrase('tat den')) return { type: 'torch_off' };
  if (phrase('bat den', 'mo den', 'den pin')) return { type: 'torch_on' };
  if (phrase('bat dau', 'khoi dong')) return { type: 'start' };
  if (word('thoi', 'huy') || phrase('khong tim', 'het roi')) return { type: 'cancel' };
  if (phrase('huong dan', 'tro giup', 'lam duoc gi', 'co the lam gi')) return { type: 'help' };
  if (phrase('dung dan', 'thoi dan')) return { type: 'cancel' };
  if (phrase('dan duong', 'loi di', 'duong di', 'di thang', 'di duoc khong', 'huong nao', 'duong nao')) return { type: 'path' };
  if (word('demo') || phrase('trinh dien', 'san khau')) return { type: 'demo' };
  if (word('tim') || phrase('o dau', 'dau roi')) return { type: 'find', target: targetOf(raw) };
  if (word('tien') || phrase('menh gia', 'to nay bao nhieu')) return { type: 'money' };
  if (word('doc', 'chu') || phrase('van ban', 'viet gi', 'ghi gi', 'bien bao')) return { type: 'read' };
  if (word('mau')) return { type: 'color' };
  if (phrase('anh sang', 'do sang', 'sang khong', 'toi khong', 'phong toi', 'co sang', 'co toi')) return { type: 'light' };
  if (phrase('truoc mat', 'phia truoc', 'co gi', 'mo ta', 'xung quanh', 'chung quanh', 'o day', 'nhin') || word('xem', 'canh')) return { type: 'describe' };
  if (word('nhanh', 'cham') || phrase('toc do')) return { type: 'speed' };
  if (phrase('tuong phan')) return { type: 'contrast' };
  if (word('dung') || phrase('tam dung', 'ket thuc')) return { type: 'stop' };
  return { type: 'unknown' };
}

// Câu gọi “trợ lý ơi”, chấp nhận các kiểu nhận dạng sai thường gặp (chợ lý, trở lý, trợ lí…)
const W = '(?:tr[ợờởỡọ]|ch[ợờởỡọ]|tro|cho)\\s*l[ýíỳỷỹyi](?![\\p{L}])(?:\\s*ơi)?';
export const hasWake = (t) => new RegExp(W, 'iu').test(t);
export const stripWake = (t) => t.replace(new RegExp(W, 'giu'), '').replace(/^[\s,.!?]+/, '').replace(/\s+/g, ' ').trim();
