import { commandIn, bare, converse, isTypedOnly, isYes, Line, line, objectsTo, PAUSE, splitNo, spokenValue, TalkIO, TalkStart } from './dialogue';
import { missingQuestions, summaryOf, valueOf } from './engine';
import { comparable, mentions } from './speech';
import { Answers, FormDef, Question } from './types';

// Lời nói chuyện ở hai bước không phải câu hỏi: quét thẻ căn cước và xem lại cả tờ khai.

export type CardStatus = 'idle' | 'failed' | 'found';

/** photo: chờ bà con chụp. manual: hỏi từng mục. use: lấy thông tin vừa đọc được trên thẻ. */
export interface CardOutcome {
  type: 'photo' | 'manual' | 'use' | 'back' | 'pause';
  say?: string;
}

interface CardTalk extends Pick<TalkStart, 'lead' | 'previous'> {
  ask: string;
  status: CardStatus;
  /** Lời báo cầm nhầm thẻ */
  warning: string;
  /** Họ tên, ngày sinh vừa đọc được trên thẻ */
  found: string;
  /** Máy có máy ảnh sau; máy tính thì chỉ chọn được ảnh có sẵn */
  hasCamera: boolean;
}

export function talkAboutCard({ ask, status, lead = '', previous, warning, found, hasCamera }: CardTalk, io: TalkIO): Promise<CardOutcome> {
  const openings: Record<CardStatus, Line> = {
    idle: line(`${lead} ${ask}`, lead),
    failed: line('Tôi chưa thấy mã trên ảnh. Bà con chụp lại gần hơn, đủ sáng. Không chụp được thì nói: tự ghi.', 'Bà con chụp lại, hoặc nói “tự ghi”.'),
    found: line(`${warning} ${io.canReadBack ? `Tôi đọc được thẻ của ${found}.` : 'Tôi đọc được thẻ, bà con xem trên màn hình.'} Đúng chưa ạ?`, 'Đúng chưa ạ?'),
  };
  const isFound = status === 'found';
  const takePhoto: CardOutcome = {
    type: 'photo',
    say: isFound ? 'Vậy bà con chụp thẻ khác giúp tôi.' : `Bà con bấm nút trên màn hình, rồi ${hasCamera ? 'chụp' : 'chọn ảnh chụp'} ô vuông nhiều chấm đen trên thẻ. Thẻ mới thì ở mặt sau, thẻ cũ thì ở mặt trước.`,
  };

  let misses = 0;
  return converse<CardOutcome>(io, openings[status], () => 900, ([spoken], last) => {
    switch (commandIn(spoken)) {
      case 'repeat':
      case 'explain': return last;
      case 'back': return { type: 'back' };
      case 'pause': return PAUSE;
      case 'type': return { type: 'manual' };
    }
    if (status === 'idle' && objectsTo(previous, spoken)) return { type: 'back' };
    if (splitNo(spoken) !== null || mentions(spoken, ['ở nhà', 'mất rồi', 'quên', 'tự nói', 'từng câu'])) return isFound ? takePhoto : { type: 'manual' };
    if (isYes(spoken) || mentions(spoken, ['có', 'đây', 'chụp', 'quét'])) return isFound ? { type: 'use' } : takePhoto;
    misses += 1;
    return misses >= 3 ? takePhoto : line('Bà con trả lời có hoặc không giúp tôi.');
  });
}

/** Tên khác của từng mục khi bà con nói "sửa địa chỉ của mẹ" */
const OTHER_NAMES: Record<string, string[]> = {
  'Họ và tên': ['tên', 'họ tên'],
  'Tên chủ nhà': ['tên', 'họ tên'],
  'Ngày sinh': ['năm sinh', 'sinh'],
  'Số căn cước': ['căn cước', 'chứng minh'],
  'Ngày cấp căn cước': ['ngày cấp'],
  'Nơi cấp căn cước': ['nơi cấp'],
  'Nơi cư trú': ['địa chỉ', 'chỗ ở', 'cư trú', 'thường trú', 'tạm trú'],
  'Quê quán': ['quê'],
  'Số bản sao': ['bản sao'],
  'Tình trạng hiện nay': ['tình trạng', 'hôn nhân'],
};

type Sections = ReturnType<typeof summaryOf>;

/** Tìm mục bà con muốn sửa: so tên mục, rồi so tên phần ("của mẹ"). Nhiều mục trùng tên thì trả hết để hỏi thêm. */
export function findRows(text: string, sections: Sections): Question[] {
  const spoken = comparable(text.replace(/(?:giùm|giúp|dùm|hộ|cho) (?:tôi|con|em|mình)/gi, ' '));
  const ownerWords = sections.flatMap(({ group }) => group.heard ?? []).flatMap((name) => name.split(' '));
  const score = ({ label }: Question) => {
    const named = [label, ...(OTHER_NAMES[label] ?? [])].filter((name) => spoken.includes(comparable(name))).map((name) => name.length);
    const words = comparable(label).trim().split(' ').filter((word) => spoken.includes(` ${word} `));
    // "tên em bé" không phải là mục "Quan hệ với em bé": trùng mỗi chữ chỉ người thì không tính
    return Math.max(0, ...named, words.length > 1 && words.some((word) => !ownerWords.includes(word)) ? words.join('').length : 0);
  };
  const rows = sections.flatMap(({ group, rows: items }) => items.map(({ question }) => ({ question, group, score: score(question) })));
  const best = Math.max(0, ...rows.map((row) => row.score));
  if (best === 0) return [];
  const matched = rows.filter((row) => row.score === best);
  const owner = spoken.includes(' của ') ? spoken.slice(spoken.indexOf(' của ')) : spoken;
  const owned = matched.filter(({ group }) => mentions(owner, group.heard ?? []));
  return (owned.length > 0 ? owned : matched).map(({ question }) => question);
}

export type ReviewOutcome = { type: 'done' | 'back' | 'type' | 'pause'; say?: string } | { type: 'edit'; id: string; say?: undefined };

interface ReviewStart {
  /** Vừa sửa xong một mục và quay lại đây */
  isBack: boolean;
  /** Cuộn tới phần đang đọc */
  onRead: (groupId: string) => void;
}

const EDIT_BY_HAND = 'Bà con bấm Sửa bên cạnh mục cần sửa giúp tôi.';

/** Xem lại cả tờ khai: bà con nói "đúng rồi", "đọc lại", hoặc "sửa ngày sinh của em bé". */
export function talkReview(form: FormDef, answers: Answers, io: TalkIO, { isBack, onRead }: ReviewStart): Promise<ReviewOutcome> {
  const sections = summaryOf(form, answers);
  const missing = missingQuestions(form, answers);
  const groupOf = (question: Question) => form.groups.find((group) => group.id === question.group)!;
  const quietMs = (text: string) => (isYes(text) ? 600 : 1300);

  /** all-right: đúng hết chưa. more: còn sửa gì nữa không. which: sửa mục nào. whose: mấy mục trùng tên, sửa mục của ai. */
  let waiting: 'all-right' | 'more' | 'which' | 'whose' = isBack ? 'more' : 'all-right';
  let sameName: Question[] = [];
  let misses = 0;

  const edit = (rows: Question[]): Line | ReviewOutcome => {
    if (rows.length === 1) return { type: 'edit', id: rows[0].id };
    sameName = rows;
    waiting = 'whose';
    const owners = Array.from(new Set(rows.map((question) => groupOf(question).title.toLocaleLowerCase('vi'))));
    return owners.length > 1
      ? line(`Của ai ạ: ${owners.join('; ')}?`)
      : line(`Mục nào ạ: ${rows.map((question) => question.label.toLocaleLowerCase('vi')).join('; ')}?`);
  };
  const askWhich = (): Line => {
    waiting = 'which';
    return line('Bà con cần sửa mục nào ạ? Ví dụ: sửa ngày sinh.');
  };
  const miss = (reason: string): Line | ReviewOutcome => {
    misses += 1;
    return misses >= 3 ? { type: 'type', say: EDIT_BY_HAND } : line(reason);
  };

  /** Đọc từng phần của tờ khai, dừng ở phần bà con nói là chưa đúng. */
  const readAloud = async (): Promise<Line | ReviewOutcome> => {
    for (const section of sections) {
      const rows = section.rows.filter(({ question }) => valueOf(question, answers) && !isTypedOnly(question));
      if (rows.length === 0) continue;
      onRead(section.group.id);
      const content = rows.map(({ question }) => `${question.label}: ${spokenValue(question, valueOf(question, answers))}.`).join(' ');
      await io.say(`Phần ${section.group.title.toLocaleLowerCase('vi')}. ${content} Phần này đúng chưa ạ?`, 'Phần này đúng chưa ạ?');
      const [spoken] = await io.hear(quietMs);
      if (!spoken || isYes(spoken)) continue;
      if (commandIn(spoken) === 'pause') return PAUSE;
      const found = findRows(spoken, [section]);
      return found.length > 0 ? edit(found) : askWhich();
    }
    waiting = 'all-right';
    return line('Tôi đọc hết rồi. Số căn cước và số điện thoại thì bà con xem trên màn hình. Đúng hết chưa ạ?', 'Đúng hết chưa ạ?');
  };

  const onReply = async ([spoken]: string[], last: Line): Promise<Line | ReviewOutcome> => {
    const words = bare(spoken);
    if (/^đọc(?: |$)/.test(words)) return io.canReadBack ? readAloud() : line('Bà con xem trên màn hình giúp tôi. Đúng hết chưa ạ?');
    switch (commandIn(spoken)) {
      case 'repeat': return last;
      case 'back': return { type: 'back' };
      case 'pause': return PAUSE;
      case 'type': return { type: 'type', say: EDIT_BY_HAND };
    }
    if (missing.length > 0 && mentions(spoken, ['nốt', 'ghi thêm', 'điền thêm', 'ghi tiếp'])) return { type: 'edit', id: missing[0].id };

    const rows = findRows(spoken, sections);
    if (waiting === 'whose') {
      const owned = sameName.filter((question) => mentions(spoken, groupOf(question).heard ?? []));
      const named = rows.filter((question) => sameName.includes(question));
      const chosen = owned.length > 0 ? owned : named;
      return chosen.length > 0 && chosen.length < sameName.length ? edit(chosen) : miss(`Tôi chưa rõ. ${EDIT_BY_HAND}`);
    }
    if (rows.length > 0) return edit(rows);
    if (waiting === 'which') return miss('Tôi chưa rõ mục nào. Bà con nói tên mục, ví dụ: ngày sinh của mẹ.');

    const isNo = splitNo(spoken) !== null;
    const wantsMore = waiting === 'more' && /^(?:có|còn)(?: |$)/.test(words);
    if (!wantsMore && (isYes(spoken) || (waiting === 'more' && isNo) || /^(?:tạo|in|tải|hết|thôi)(?: |$)/.test(words))) return { type: 'done' };
    if (wantsMore || isNo) return askWhich();
    return miss('Tôi chưa hiểu. Đúng hết thì bà con nói: đúng rồi. Cần sửa thì nói: sửa, rồi tên mục.');
  };

  const examples = ['“đúng rồi”', '“sửa…”', io.canReadBack && '“đọc lại”', missing.length > 0 && '“ghi nốt”'].filter(Boolean);
  const opening = isBack
    ? line('Tôi ghi lại rồi. Còn chỗ nào cần sửa nữa không ạ?')
    : line(
        [
          'Tôi hỏi xong rồi. Bà con xem lại trên màn hình giúp tôi.',
          missing.length > 0 && `Còn ${missing.length} mục chưa ghi, muốn ghi nốt thì nói: ghi nốt.`,
          io.canReadBack && 'Muốn nghe tôi đọc thì nói: đọc lại.',
          'Cần sửa thì nói: sửa, rồi tên mục. Đúng hết thì nói: đúng rồi.',
        ].filter(Boolean).join(' '),
        `Bà con nói ${examples.join(', ')}.`
      );
  return converse<ReviewOutcome>(io, opening, quietMs, onReply);
}
