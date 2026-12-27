import { capitalizeFirst, comparable, NUMBER_RUN, runToDigits, SLASH_WORD, stripPoliteWords, toSlashes } from './speech';

// Địa chỉ đọc liền một hơi thành địa chỉ ghi được lên tờ khai, và sửa từng phần của địa chỉ đó.

/** Các phần của một địa chỉ, từ nhỏ tới lớn. Phần không có chữ nào ở đây là số nhà, tên đường hoặc tên bệnh viện, cơ quan. */
const UNITS = ['tổ(?= \\d)', 'khu phố|tổ dân phố|ấp|thôn', 'phường|xã|thị trấn|đặc khu', 'quận|huyện|thị xã', 'tỉnh|thành phố|tp\\.?'];
const NUMBER = 0;
const STREET = 1;
const [WARD, , PROVINCE] = [4, 5, 6];
const FIRST_UNIT = 2; // bậc của "tổ"

const UNIT_WORDS = 'phường|xã|thị trấn|đặc khu|quận|huyện|thị xã|thành phố|tỉnh|khu phố|tổ dân phố|ấp|thôn';
const INSTITUTIONS = 'bệnh viện|nhà bảo sanh|nhà hộ sinh|trung tâm|trạm|phòng khám|công an|tòa án|toà án|ủy ban|ubnd|trường|công ty';
const PLACE_HEADS = `${UNIT_WORDS}|đường|phố|hẻm|làng|buôn|chợ|chung cư|cư xá|khu dân cư|khu đô thị|khu công nghiệp|bệnh viện(?: đa khoa| phụ sản)?(?: khu vực)?|nhà bảo sanh|nhà hộ sinh|trung tâm y tế|trạm y tế|phòng khám|(?:số|hẻm) \\d[\\d/]*[a-z]?(?: bis)?`;

const CITIES = 'Hồ Chí Minh|Hà Nội|Đà Nẵng|Hải Phòng|Cần Thơ|Huế';
// Có cả tên trước khi sáp nhập tỉnh: giấy tờ của bà con còn ghi tên cũ
const PROVINCES = 'An Giang|Bà Rịa Vũng Tàu|Bạc Liêu|Bắc Giang|Bắc Kạn|Bắc Ninh|Bến Tre|Bình Dương|Bình Định|Bình Phước|Bình Thuận|Cà Mau|Cao Bằng|Đắk Lắk|Đắk Nông|Điện Biên|Đồng Nai|Đồng Tháp|Gia Lai|Hà Giang|Hà Nam|Hà Tĩnh|Hải Dương|Hậu Giang|Hòa Bình|Hưng Yên|Khánh Hòa|Kiên Giang|Kon Tum|Lai Châu|Lạng Sơn|Lào Cai|Lâm Đồng|Long An|Nam Định|Nghệ An|Ninh Bình|Ninh Thuận|Phú Thọ|Phú Yên|Quảng Bình|Quảng Nam|Quảng Ngãi|Quảng Ninh|Quảng Trị|Sóc Trăng|Sơn La|Tây Ninh|Thái Bình|Thái Nguyên|Thanh Hóa|Tiền Giang|Trà Vinh|Tuyên Quang|Vĩnh Long|Vĩnh Phúc|Yên Bái';

/** Số đọc bằng chữ trong địa chỉ: "số mười hai xuyệt năm" -> "số 12/5", "khu phố ba" -> "khu phố 3". Tên riêng (đường Ba Tháng Hai) thì để yên. */
function digitsInPlace(text: string): string {
  const before = `(^|[\\s,])(số|hẻm|ngõ|tổ|khu phố|ấp|lầu|tầng|phường|quận|${SLASH_WORD})\\s+`;
  const after = `(?=$|[,./]|\\s+(?:${SLASH_WORD}|${UNIT_WORDS}|đường|phố|hẻm|ngõ|tổ|[a-d]|bis)(?:[\\s,]|$))`;
  const withLeads = text
    .replace(new RegExp(`(^|[\\s,])(${NUMBER_RUN})(?=\\s+${SLASH_WORD}\\s)`, 'gi'), (_, space: string, run: string) => space + runToDigits(run))
    .replace(new RegExp(`${before}(${NUMBER_RUN})${after}`, 'gi'), (_, space: string, lead: string, run: string) => `${space}${lead} ${runToDigits(run)}`);
  // Lượt hai cho số đứng ngay sau dấu xuyệt vừa đổi
  return toSlashes(withLeads.replace(new RegExp(`(\\d\\s+${SLASH_WORD}\\s+)(${NUMBER_RUN})${after}`, 'gi'), (_, lead: string, run: string) => lead + runToDigits(run)));
}

/** "xã Long Hậu Long An" -> "xã Long Hậu tỉnh Long An": nói địa chỉ thì hay bỏ chữ "tỉnh". "Phường Bình Thuận" thì để yên. */
function nameProvince(text: string): string {
  const [, before = '', name] = text.match(new RegExp(`^(?:(.*\\S)[\\s,]+)?(${CITIES}|${PROVINCES}|hcm)$`, 'i')) ?? [];
  if (!name) return text;
  const isOwnName = new RegExp(`(?:^|\\s)(?:${PLACE_HEADS})$`, 'i').test(before);
  const isInInstitution = new RegExp(`(?:^|\\s)(?:${INSTITUTIONS})(?:\\s|$)`, 'i').test(before) && placeUnits(before).length === 0;
  if (isOwnName || isInInstitution) return text;
  const fullName = /^hcm$/i.test(name) ? 'Hồ Chí Minh' : name;
  return `${before} ${new RegExp(`^(?:${CITIES})$`, 'i').test(fullName) ? 'thành phố' : 'tỉnh'} ${fullName}`.trim();
}

/** Máy nghe ra toàn chữ thường thì viết hoa tên riêng: "phường tân thuận" -> "phường Tân Thuận". */
const capitalizePlaces = (text: string) =>
  text.replace(
    new RegExp(`(^|[\\s,])(${PLACE_HEADS})\\s+(?!(?:số|bis|${PLACE_HEADS})(?:[\\s,]|$))([^,]+?)(?=,|$|\\s+(?:${PLACE_HEADS})(?:[\\s,]|$))`, 'gi'),
    (match, space: string, head: string, name: string) =>
      name === name.toLocaleLowerCase('vi') ? `${space}${head} ${name.split(' ').map(capitalizeFirst).join(' ')}` : match
  );

/** Địa chỉ đọc liền một hơi: đổi số nhà, thêm dấu phẩy trước phường, tỉnh..., viết hoa tên riêng. */
export function tidyPlace(text: string): string {
  const spoken = digitsInPlace(stripPoliteWords(text))
    .replace(/^(?:(?:tôi|mình|nhà|em bé|bé|cháu|con|mẹ|má|cha|ba|bố|nó|người đó|hiện|nay|đang|sinh|sống|cư trú|thường trú|tạm trú|đăng ký|quê|quán|gốc|của|là)\s+)*(?:ở|tại|địa chỉ(?:\s+là)?)\s+/i, '')
    .replace(/^quê(?:\s+quán)?(?:\s+là)?\s+/i, '')
    .replace(/[\s,]+(?:nước )?việt nam$/i, '')
    .replace(/(^|[\s,])tp\.?\s*(?=hcm|\S)/gi, '$1thành phố ')
    .replace(/thành phố hcm$/i, 'thành phố Hồ Chí Minh');
  const place = nameProvince(spoken).replace(new RegExp(`([^\\s,])\\s+(?=(?:${UNIT_WORDS})\\s)`, 'gi'), (match, before: string, offset: number, whole: string) => {
    // "tổ dân phố", "UBND phường", "Công an thành phố" là một cụm, không tách ở giữa
    const previousWord = whole.slice(0, offset + before.length).split(/[\s,]+/).pop()!.toLocaleLowerCase('vi');
    return ['dân', 'ubnd', 'an', 'nhân', 'viện', 'sản', 'tế', 'sinh'].includes(previousWord) ? match : `${before}, `;
  });
  return capitalizeFirst(capitalizePlaces(place));
}

/** Tên phường, tỉnh... có trong một địa chỉ. */
export const placeUnits = (text: string) =>
  text.toLocaleLowerCase('vi').match(new RegExp(`(?:^|[\\s,])(?:${UNIT_WORDS})(?=\\s)`, 'g'))?.map((unit) => unit.replace(/^[\s,]+/, '')) ?? [];

const hasUnit = (place: string, level: number) => new RegExp(`(?:^|[\\s,])(?:${UNITS[level - FIRST_UNIT]})\\s`, 'i').test(place);

/** Câu hỏi thêm khi địa chỉ thiếu phường, xã hoặc tỉnh, thành phố. */
export function askMissingPlace(place: string): string | undefined {
  if (!hasUnit(place, WARD)) return hasUnit(place, PROVINCE) ? 'Thuộc phường, xã nào ạ?' : 'Thuộc phường, xã nào, tỉnh, thành phố nào ạ?';
  return hasUnit(place, PROVINCE) ? undefined : 'Thuộc tỉnh, thành phố nào ạ?';
}

interface Part {
  level: number;
  text: string;
}

function placeParts(place: string): Part[] {
  return place.split(/,\s*/).flatMap((text) => {
    const level = UNITS.findIndex((unit) => new RegExp(`^(?:${unit})\\s`, 'i').test(text));
    if (level >= 0) return [{ level: level + FIRST_UNIT, text }];
    const [, number, street] = text.match(/^((?:(?:nhà )?số )?\d[\d/]*[a-z]?(?: bis)?)(?:\s+(.+))?$/i) ?? [];
    if (!number) return [{ level: STREET, text }];
    return street ? [{ level: NUMBER, text: number }, { level: STREET, text: street }] : [{ level: NUMBER, text: number }];
  });
}

const lowerUnit = (text: string) => text.replace(new RegExp(`^(?:${UNIT_WORDS}|tổ|đường|hẻm)\\s`, 'i'), (unit) => unit.toLocaleLowerCase('vi'));

function joinPlace(parts: Part[]): string {
  const sorted = [...parts].sort((a, b) => a.level - b.level);
  return capitalizeFirst(
    sorted.reduce((place, { level, text }, index) => {
      if (index === 0) return text;
      return `${place}${sorted[index - 1].level === NUMBER && level === STREET ? '' : ','} ${lowerUnit(text)}`;
    }, '')
  );
}

/** Ghép phần vừa nghe vào địa chỉ đang ghi: "số 14" chỉ thay số nhà, "xã Tân Phú" chỉ thay phường, chưa có thì chèn đúng chỗ. */
export function mergePlace(place: string, heard: string): string {
  let current = place;
  const added = placeParts(heard).filter(({ level, text }) => {
    // Phường nằm trong tên cơ quan: "UBND phường Tân Thuận"
    const inside = level < FIRST_UNIT ? null : new RegExp(`([^\\s,]\\s)(?:${UNITS[level - FIRST_UNIT]})\\s[^,]+`, 'i');
    if (!inside?.test(current)) return true;
    current = current.replace(inside, (_, before: string) => before + lowerUnit(text));
    return false;
  });
  const levels = added.map(({ level }) => level);
  const highest = Math.max(...levels);
  // Đọc cả số nhà, tên đường lẫn phường là đọc lại từ đầu: chỉ giữ phần chưa nhắc tới ở cuối
  const isRestated = highest >= WARD && Math.min(...levels) <= STREET;
  const kept = placeParts(current).filter(
    ({ level, text }) => !levels.includes(level) && !(isRestated && level < highest) && !added.some((part) => comparable(part.text).includes(comparable(text)))
  );
  return joinPlace([...kept, ...added]);
}

/** Bà con đáp câu askMissingPlace: chỉ nói tên thì thêm chữ "phường", "tỉnh"... rồi ghép vào địa chỉ. */
export function addMissingPlace(place: string, spoken: string): string {
  const parts = placeParts(tidyPlace(/sài gòn/i.test(spoken) ? spoken.replace(/(?:thành phố\s+)?sài gòn/i, 'thành phố Hồ Chí Minh') : spoken));
  if (parts.some(({ level, text }) => level === NUMBER || /^(?:đường|hẻm)\s/i.test(text))) return mergePlace(place, joinPlace(parts));
  const isInCity = [place, ...parts.map(({ text }) => text)].some((text) => /thành phố/i.test(text));
  const missing = hasUnit(place, WARD) ? { level: PROVINCE, unit: 'tỉnh' } : { level: WARD, unit: isInCity ? 'phường' : 'xã' };
  return mergePlace(place, joinPlace(parts.map((part) => (part.level === STREET ? { level: missing.level, text: `${missing.unit} ${part.text.split(' ').map(capitalizeFirst).join(' ')}` } : part))));
}
