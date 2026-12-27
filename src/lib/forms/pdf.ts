import fontkit from '@pdf-lib/fontkit';
import { PDFDocument } from 'pdf-lib';
import { dateInWords, splitDate } from './dates';
import { maritalStatusText, purposeText } from './ketHon';
import { personInForm } from './khaiSinh';
import { identityText } from './people';
import { resolveAnswers } from './engine';
import { Line, PdfSheet } from './pdfSheet';
import { Answers, FormDef } from './types';
import { drawConstructionForm } from './xayDungPdf';

// Bốn tờ khai hộ tịch: viết đè lên đúng mẫu gốc trong src/assets/forms.
// Toạ độ đo trên chính các tệp đó: thay tệp mẫu thì phải đo lại từng dòng.

export type AssetName =
  | 'khai-sinh.pdf' | 'khai-sinh-lai.pdf' | 'ket-hon.pdf' | 'xac-nhan-hon-nhan.pdf'
  | 'tinos-regular.ttf' | 'tinos-bold.ttf' | 'tinos-italic.ttf';
type LoadAsset = (name: AssetName) => Promise<ArrayBuffer | Uint8Array>;

const SIGNED_AT = 'phường Tân Thuận';

const upper = (text?: string) => text?.toLocaleUpperCase('vi');
const shortAgency = (text?: string) => text?.replace(/ủy ban nhân dân|uỷ ban nhân dân/gi, 'UBND');

/** Dòng giấy tờ của cha, mẹ trên mẫu chỉ có một dòng: viết đủ thì chữ còn cỡ 8, khó đọc. */
const shortIdentity = (text: string) => text.replace('Căn cước công dân', 'CCCD').replace('Cục Cảnh sát', 'Cục CS');

const personOf = (v: Answers, key: string) => ({
  name: upper(v[`${key}-ten`]),
  birthday: v[`${key}-ngay-sinh`],
  gender: v[`${key}-gioi-tinh`],
  ethnicity: v[`${key}-dan-toc`],
  nationality: v[`${key}-quoc-tich`],
  residence: v[`${key}-cu-tru`],
  identity: identityText(v, key),
});

function writeCopies(sheet: PdfSheet, count: string | undefined, yes: [number, number], no: [number, number], quantity: Line) {
  if (!count) return;
  sheet.tick(count === '0' ? no : yes);
  if (count !== '0') sheet.writeCentered(quantity, count.padStart(2, '0'), 11);
}

function writeParent(sheet: PdfSheet, v: Answers, key: string, lines: Record<'name' | 'birthday' | 'ethnicity' | 'nationality' | 'identity', Line> & { residence: Line[] }) {
  const parent = personOf(v, key);
  sheet.write([lines.name], parent.name);
  sheet.write([lines.birthday], parent.birthday);
  sheet.write([lines.ethnicity], parent.ethnicity);
  sheet.write([lines.nationality], parent.nationality);
  sheet.write(lines.residence, parent.residence);
  sheet.write([lines.identity], shortIdentity(parent.identity));
}

const SHEETS: Record<string, (sheet: PdfSheet, v: Answers) => void> = {
  'khai-sinh': (sheet, v) => {
    const applicant = personOf(v, 'nyc');
    sheet.write([[217.1, 495.7, 114.8]], v['kinh-gui']);
    sheet.write([[256, 550.8, 148.7]], applicant.name);
    sheet.write([[194.3, 550.8, 167.5]], applicant.birthday);
    sheet.write([[141, 550.8, 186.5], [72, 550.8, 205.4]], applicant.residence);
    sheet.write([[171.7, 550.8, 224.4], [71.3, 550.8, 243.4]], applicant.identity);
    sheet.write([[255.9, 550.8, 262.3]], v['nyc-quan-he']);

    sheet.write([[171.7, 550.8, 300.3]], upper(v['be-ten']));
    sheet.write([[195.2, 338.1, 319.1]], v['be-ngay-sinh']);
    sheet.write([[414.6, 550.8, 319.1], [71.3, 550.8, 338.1]], dateInWords(v['be-ngay-sinh'] ?? ''));
    sheet.write([[121.5, 196.2, 357]], v['be-gioi-tinh']);
    sheet.write([[243.9, 328.3, 357]], v['be-dan-toc']);
    sheet.write([[388.7, 550.8, 357]], v['be-quoc-tich']);
    sheet.write([[132.8, 550.8, 376], [71.3, 550.8, 394.9]], v['be-noi-sinh']);
    sheet.write([[129.5, 550.8, 413.9]], v['be-que-quan']);

    writeParent(sheet, v, personInForm(v, 'me'), {
      name: [229.3, 550.8, 433], birthday: [137.9, 316.7, 451.7], ethnicity: [376.9, 438.6, 451.7], nationality: [506.5, 551.9, 451.7],
      residence: [[145.7, 550.8, 470.7], [71.3, 550.8, 489.7]], identity: [171.7, 550.8, 508.6],
    });
    writeParent(sheet, v, personInForm(v, 'cha'), {
      name: [231.8, 550.8, 527.7], birthday: [137.9, 313.4, 546.5], ethnicity: [370.4, 432.1, 546.5], nationality: [502.2, 550.8, 546.5],
      residence: [[142.6, 550.8, 565.4], [71.3, 550.8, 584.4]], identity: [171.7, 550.8, 603.4],
    });

    const registered = splitDate(v['gcn-ngay'] ?? '');
    sheet.writeCentered([88.3, 117.5, 637.4], v['gcn-so']);
    sheet.writeCentered([180.4, 216, 637.4], v['gcn-quyen']);
    sheet.writeCentered([294.2, 309.2, 637.4], registered.day);
    sheet.writeCentered([343.3, 358.3, 637.4], registered.month);
    sheet.writeCentered([386.2, 415.4, 637.4], registered.year);
    sheet.write([[432.4, 552.7, 637.4]], shortAgency(v['gcn-noi']));

    sheet.writeCentered([259.9, 342.3, 709.1], SIGNED_AT);
    sheet.writeCentered([350, 514, 812.3], v['nyc-ten']);
    sheet.write([[176.6, 311.6, 770.6]], v['sdt']);
    writeCopies(sheet, v['ban-sao'], [197.3, 788.4], [249.6, 788.4], [114.2, 138.9, 808.2]);
  },

  'khai-sinh-lai': (sheet, v) => {
    const applicant = personOf(v, 'nyc');
    const subject = personOf(v, personInForm(v, 'be'));
    sheet.write([[230, 502.2, 113]], v['kinh-gui']);
    sheet.write([[268.9, 550.8, 140.8]], applicant.name);
    sheet.write([[207.3, 550.8, 160.1]], applicant.birthday);
    sheet.write([[155.5, 550.8, 179.5], [87.5, 550.8, 199]], applicant.residence);
    sheet.write([[187.9, 550.8, 218.4], [87.5, 550.8, 237.8]], applicant.identity);
    sheet.write([[272.1, 550.8, 257.3]], v['nyc-quan-he']);

    sheet.write([[187.9, 550.8, 296.3]], subject.name);
    sheet.write([[209.3, 342.5, 315.6]], subject.birthday);
    sheet.write([[417.8, 550.8, 315.6], [87.5, 550.8, 335]], dateInWords(subject.birthday ?? ''));
    sheet.write([[135.6, 210.3, 354.5]], v['be-gioi-tinh']);
    sheet.write([[262.3, 358.9, 354.5]], v['be-dan-toc']);
    sheet.write([[418, 550.8, 354.5]], v['be-quoc-tich']);
    sheet.write([[149, 550.8, 374]], v['be-noi-sinh']);
    sheet.write([[142.5, 550.8, 393.4]], v['be-que-quan']);

    writeParent(sheet, v, personInForm(v, 'me'), {
      name: [239.8, 550.8, 413], birthday: [152, 259.2, 432.3], ethnicity: [316.3, 371.6, 432.3], nationality: [438.5, 550.8, 432.3],
      residence: [[158.7, 550.8, 451.7], [87.5, 550.8, 471.2]], identity: [187.9, 550.8, 490.6],
    });
    writeParent(sheet, v, personInForm(v, 'cha'), {
      name: [243, 550.8, 510.2], birthday: [152, 259.2, 529.5], ethnicity: [316.3, 371.6, 529.5], nationality: [441, 550.8, 529.5],
      residence: [[158.7, 550.8, 548.9], [87.5, 550.8, 568.4]], identity: [187.9, 550.8, 587.8],
    });

    const registered = splitDate(v['cu-ngay'] ?? '');
    sheet.write([[230, 550.8, 607.3]], v['cu-noi']);
    sheet.write([[192.5, 297.5, 626.7]], v['cu-so']);
    sheet.writeCentered([363.8, 406, 626.7], v['cu-quyen']);
    sheet.writeCentered([437.8, 457.8, 626.7], registered.day);
    sheet.writeCentered([467.9, 500.4, 626.7], registered.month);
    sheet.writeCentered([503.2, 550.7, 626.7], registered.year);

    sheet.writeCentered([236.8, 319.2, 682], SIGNED_AT);
    sheet.writeCentered([345, 506.2, 783], v['nyc-ten']);
    writeCopies(sheet, v['ban-sao'], [200.4, 750.6], [249.6, 750.6], [124.4, 146.9, 769.2]);
  },

  'ket-hon': (sheet, v) => {
    const rows = {
      name: [219.2, 270.8], birthday: [271.3, 297.1], ethnicity: [297.5, 323.4], nationality: [323.9, 349.7],
      residence: [350.2, 401.8], identity: [402.2, 453.9], times: [454.4, 480.2],
    };
    sheet.write([[206.9, 446.9, 156.3]], v['kinh-gui']);
    for (const [key, left, right, signature] of [['nu', 194.2, 380.5, [223, 393]], ['nam', 381, 566.7, [396, 566]]] as const) {
      const person = { ...personOf(v, key), times: v[`${key}-lan`] };
      for (const [name, [top, bottom]] of Object.entries(rows)) {
        sheet.writeInCell([left, top, right, bottom], person[name as keyof typeof rows]);
      }
      sheet.writeCentered([signature[0], signature[1], 686.3], v[`${key}-ten`]);
    }
    sheet.writeCentered([248.6, 348.6, 574.4], 'Phường Tân Thuận');
    writeCopies(sheet, v['ban-sao'], [182.9, 733], [235.5, 733], [100, 124.6, 755.3]);
  },

  'xac-nhan-hon-nhan': (sheet, v) => {
    const isSelf = v['cho-ai'] !== 'nguoi-khac';
    const applicant = personOf(v, 'nyc');
    const subject = personOf(v, isSelf ? 'nyc' : 'nd');
    sheet.write([[262.4, 544.3, 172.1]], applicant.name);
    sheet.write([[204, 544.3, 192.1]], applicant.birthday);
    sheet.write([[152.3, 544.3, 212.1], [81, 544.3, 232.1]], applicant.residence);
    sheet.write([[181.4, 544.3, 252.1], [81, 544.3, 272.1]], applicant.identity);
    sheet.write([[418, 544.3, 292.1]], isSelf ? 'Bản thân' : v['nyc-quan-he']);

    sheet.write([[181.4, 544.3, 332.1]], subject.name);
    sheet.write([[204, 544.3, 352.1]], subject.birthday);
    sheet.write([[147.1, 234.8, 372.1]], subject.gender);
    sheet.write([[301, 392, 372.1]], subject.ethnicity);
    sheet.write([[463.3, 544.3, 372.1]], subject.nationality);
    sheet.write([[152.3, 544.3, 392.1], [81, 544.3, 412.1]], subject.residence);
    sheet.write([[181.4, 544.3, 432.1], [81, 544.3, 452.1]], subject.identity);
    sheet.write([[200.9, 544.3, 472.1], [81, 544.3, 492.1], [81, 544.3, 512.1], [81, 544.3, 532.1]], maritalStatusText(v));
    sheet.write(
      [[372.6, 544.3, 552.1], [81, 544.3, 572.1], [81, 544.3, 592.1], [81, 544.3, 612.1], [81, 544.3, 632.1], [81, 544.3, 652.1]],
      purposeText(v, identityText(v, 'kh'))
    );

    sheet.writeCentered([322.1, 394.5, 706.4], SIGNED_AT);
    sheet.writeCentered([338, 508, 815], v['nyc-ten']);
    sheet.write([[171.2, 270.2, 794.8]], v['sdt']);
  },
};

/** Tạo tờ khai đã điền, ngay trên máy của bà con. */
export async function buildPdf(form: FormDef, answers: Answers, load: LoadAsset): Promise<Uint8Array> {
  const values = resolveAnswers(form, answers);
  const fillSheet = SHEETS[form.id];
  const [regular, template] = await Promise.all([load('tinos-regular.ttf'), fillSheet && load(`${form.id}.pdf` as AssetName)]);

  const doc = template ? await PDFDocument.load(template) : await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(form.title);
  // Phông đã rút gọn sẵn (27 KB) nên nhúng nguyên, không để pdf-lib cắt thêm
  const font = await doc.embedFont(regular);

  if (fillSheet) fillSheet(new PdfSheet(doc.getPage(0), font), values);
  else {
    const [bold, italic] = await Promise.all([load('tinos-bold.ttf'), load('tinos-italic.ttf')]);
    drawConstructionForm(doc, { regular: font, bold: await doc.embedFont(bold), italic: await doc.embedFont(italic) }, values);
  }
  return doc.save();
}
