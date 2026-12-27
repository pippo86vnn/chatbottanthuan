import { has } from './engine';
import { addresseeQuestion } from './people';
import { isKiosk } from '../kiosk';
import { FormDef, Question, When } from './types';

const hasRepresentative: When = (a) => a['dd-co'] === 'co';
const hasDesigner: When = (a) => a['tk-co'] === 'co';
const hasReviewer: When = (a) => a['tt-co'] === 'co';
const YES_NO = [{ value: 'co', label: 'Có' }, { value: 'khong', label: 'Không có', heard: ['không', 'chưa'] }];
const ON_DRAWING = 'Số này ghi trên bản vẽ thiết kế.';

/** Phần chi tiết theo tầng mà mẫu yêu cầu ghi kèm trong ngoặc. */
const byFloor = (id: string, label: string, ask: string, example: string, spokenExample: string): Question => ({
  id, group: 'nha', kind: 'text', label, ask, hint: `Ví dụ: ${example}`, say: `${ask} Ví dụ: ${spokenExample}`, isFloors: true, maxLength: 160, isRequired: true,
});

export const xayDung: FormDef = {
  id: 'xay-dung',
  title: 'Đơn đề nghị cấp giấy phép xây dựng nhà ở riêng lẻ',
  prepare: ['Thẻ căn cước của chủ nhà', 'Sổ hồng hoặc giấy tờ đất', 'Bản vẽ thiết kế, có ghi diện tích, chiều cao từng tầng'],
  groups: [
    { id: 'chu', title: 'Chủ nhà', heard: ['chủ nhà', 'tôi'] },
    { id: 'dat', title: 'Thửa đất', heard: ['đất'] },
    { id: 'nha', title: 'Căn nhà sẽ xây', heard: ['nhà'] },
    { id: 'tk', title: 'Đơn vị thiết kế', heard: ['thiết kế', 'thẩm tra'] },
    { id: 'gui', title: 'Giấy tờ gửi kèm' },
  ],
  questions: [
    { id: 'chu-quet', group: 'chu', kind: 'scan', label: 'Quét thẻ căn cước', person: 'chu', ask: 'Bà con có thẻ căn cước của chủ nhà ở đây không?', skip: false, isAsked: () => !isKiosk },
    {
      id: 'chu-ten', group: 'chu', kind: 'name', label: 'Tên chủ nhà', ask: 'Họ và tên đầy đủ của chủ nhà là gì?', hint: 'Người đứng tên trên giấy tờ đất.', isRequired: true,
      isAsked: (a) => a['chu-quet'] !== 'xong' || !has(a, 'chu-ten'),
    },
    {
      id: 'chu-so', group: 'chu', kind: 'card', label: 'Số căn cước', ask: 'Số căn cước của chủ nhà?', hint: '12 số in trên thẻ, bà con bấm giúp tôi.', person: 'chu', isRequired: true,
      isAsked: (a) => a['chu-quet'] !== 'xong' || !has(a, 'chu-so'),
    },
    { id: 'sdt', group: 'chu', kind: 'phone', label: 'Số điện thoại', ask: 'Số điện thoại của chủ nhà?', isRequired: true },
    { id: 'dd-co', group: 'chu', kind: 'choice', label: 'Có người đại diện', ask: 'Có người khác đứng ra làm đơn thay chủ nhà không?', skip: false, choices: YES_NO },
    { id: 'dd-ten', group: 'chu', kind: 'name', label: 'Người đại diện', ask: 'Họ và tên của người đại diện là gì?', isRequired: true, when: hasRepresentative },
    { id: 'dd-chuc-vu', group: 'chu', kind: 'text', label: 'Chức vụ', ask: 'Người đại diện giữ chức vụ gì?', hint: 'Người nhà đứng ra làm thay thì bỏ qua.', maxLength: 40, skip: 'Không có', when: hasRepresentative },
    { id: 'dd-so', group: 'chu', kind: 'card', label: 'Số căn cước người đại diện', ask: 'Số căn cước của người đại diện?', hint: '12 số in trên thẻ, bà con bấm giúp tôi.', when: hasRepresentative, isRequired: true },

    { id: 'dat-lo', group: 'dat', kind: 'text', label: 'Lô đất số', ask: 'Thửa đất số mấy?', hint: 'Xem trên sổ hồng, ghi cả tờ bản đồ. Ví dụ: 125, tờ bản đồ số 18.', maxLength: 40, isRequired: true, say: 'Thửa đất số mấy, tờ bản đồ số mấy? Bà con xem trên sổ hồng.', drop: /^(?:(?:lô|thửa|đất|số|là)\s+)+/i },
    { id: 'dat-dien-tich', group: 'dat', kind: 'number', unit: 'm²', label: 'Diện tích đất', ask: 'Thửa đất rộng bao nhiêu mét vuông?', isRequired: true },
    { id: 'dat-tai', group: 'dat', kind: 'text', label: 'Tại', ask: 'Thửa đất ở số nhà, hẻm nào?', hint: 'Ví dụ: Số 12/5, khu phố 3. Chưa có số nhà thì ghi khu phố.', isPlace: true, maxLength: 50, isRequired: true },
    { id: 'dat-duong', group: 'dat', kind: 'text', label: 'Đường, phố', ask: 'Thửa đất ở đường nào?', hint: 'Ví dụ: Huỳnh Tấn Phát.', isProperName: true, drop: /^(?:ở\s+)?(?:đường|phố)\s+/i, maxLength: 50, isRequired: true },
    {
      id: 'dat-phuong', group: 'dat', kind: 'choice', label: 'Phường, xã', ask: 'Thửa đất thuộc phường nào?', isRequired: true,
      choices: [{ value: 'Tân Thuận', label: 'Phường Tân Thuận', heard: ['tân thuận'] }], other: 'Phường, xã khác', isProperName: true, drop: /^(?:(?:ở|thuộc)\s+)?(?:phường|xã)\s+/i,
    },
    { id: 'dat-tinh', group: 'dat', kind: 'text', label: 'Tỉnh, thành phố', ask: 'Thửa đất thuộc tỉnh, thành phố nào?', maxLength: 40, isAsked: () => false, fallback: () => 'Hồ Chí Minh' },

    {
      id: 'nha-cap', group: 'nha', kind: 'choice', label: 'Cấp công trình', ask: 'Căn nhà thuộc công trình cấp mấy?', hint: 'Đơn vị thiết kế ghi trên bản vẽ. Chưa rõ thì để trống, hỏi lại rồi ghi tay.',
      choices: [
        { value: 'Cấp IV', label: 'Cấp IV', heard: ['cấp tư', 'bốn', '4'], say: 'công trình cấp bốn' },
        { value: 'Cấp III', label: 'Cấp III', heard: ['ba', '3'], say: 'công trình cấp ba' },
        { value: 'Cấp II', label: 'Cấp II', heard: ['hai', '2'], say: 'công trình cấp hai' },
      ],
      isRequired: true,
    },
    { id: 'nha-tret', group: 'nha', kind: 'number', unit: 'm²', label: 'Diện tích xây dựng tầng 1 (tầng trệt)', ask: 'Tầng trệt xây bao nhiêu mét vuông?', hint: ON_DRAWING, isRequired: true },
    { id: 'nha-san', group: 'nha', kind: 'number', unit: 'm²', label: 'Tổng diện tích sàn', ask: 'Tổng diện tích sàn của các tầng là bao nhiêu mét vuông?', hint: ON_DRAWING, isRequired: true },
    byFloor('nha-san-tang', 'Diện tích sàn từng tầng', 'Diện tích sàn của từng tầng là bao nhiêu?', 'tầng trệt 60 m², lầu 1 65 m², lầu 2 65 m², tum 20 m².', 'tầng trệt 60 mét vuông, lầu một 65 mét vuông.'),
    { id: 'nha-cao', group: 'nha', kind: 'number', unit: 'm', label: 'Chiều cao công trình', ask: 'Căn nhà cao bao nhiêu mét?', hint: ON_DRAWING, isRequired: true },
    byFloor('nha-cao-tang', 'Chiều cao từng tầng', 'Chiều cao của từng tầng là bao nhiêu?', 'tầng trệt 3,8 m, lầu 1 3,4 m, lầu 2 3,4 m, tum 2,8 m.', 'tầng trệt 3 mét 8, lầu một 3 mét 4.'),
    byFloor('nha-tang', 'Số tầng', 'Căn nhà có những tầng nào?', '03 tầng gồm trệt, lầu 1, lầu 2, và tum. Không có tầng hầm.', 'ba tầng gồm trệt, lầu một, lầu hai, không có tầng hầm.'),
    { id: 'nha-cot', group: 'nha', kind: 'text', label: 'Cốt xây dựng (m)', ask: 'Cốt xây dựng là bao nhiêu mét?', hint: 'Độ cao nền nhà ghi trên bản vẽ, ví dụ: +0,20.', maxLength: 20, skip: 'Chưa rõ' },
    { id: 'nha-lui', group: 'nha', kind: 'number', unit: 'm', label: 'Khoảng lùi', ask: 'Nhà lùi vào bao nhiêu mét?', hint: 'Khoảng cách từ ranh đất phía trước tới mặt tiền nhà.', skip: 'Không có' },
    { id: 'nha-thang', group: 'nha', kind: 'number', unit: 'tháng', label: 'Thời gian hoàn thành', ask: 'Dự kiến xây xong trong mấy tháng?', isRequired: true },

    { id: 'tk-co', group: 'tk', kind: 'choice', label: 'Có đơn vị thiết kế', ask: 'Bản vẽ có đơn vị hoặc kỹ sư thiết kế đứng tên không?', hint: 'Không biết rõ thì chọn Không có, đơn vị thiết kế sẽ ghi tay vào đơn.', skip: false, choices: YES_NO },
    { id: 'tk-ten', group: 'tk', kind: 'text', label: 'Tổ chức, cá nhân thiết kế', ask: 'Đơn vị hoặc kỹ sư thiết kế tên gì?', maxLength: 90, isRequired: true, when: hasDesigner },
    { id: 'tk-ma', group: 'tk', kind: 'text', label: 'Mã số chứng chỉ', ask: 'Mã số chứng chỉ của đơn vị hoặc kỹ sư đó?', hint: 'In trên khung tên của bản vẽ.', maxLength: 40, typedOnly: true, skip: 'Không biết', when: hasDesigner },
    { id: 'tk-chu-tri', group: 'tk', kind: 'text', label: 'Chủ nhiệm, chủ trì thiết kế', ask: 'Ai là chủ nhiệm, chủ trì thiết kế?', hint: 'Ghi họ tên và mã số chứng chỉ hành nghề của từng người.', maxLength: 160, skip: 'Không biết', when: hasDesigner },
    { id: 'tt-co', group: 'tk', kind: 'choice', label: 'Có đơn vị thẩm tra', ask: 'Bản vẽ có đơn vị thẩm tra không?', hint: 'Không có dấu thẩm tra trên bản vẽ thì chọn Không có.', skip: false, choices: YES_NO },
    { id: 'tt-ten', group: 'tk', kind: 'text', label: 'Tổ chức, cá nhân thẩm tra', ask: 'Đơn vị thẩm tra tên gì?', maxLength: 90, isRequired: true, when: hasReviewer },
    { id: 'tt-ma', group: 'tk', kind: 'text', label: 'Mã số chứng chỉ thẩm tra', ask: 'Mã số chứng chỉ của đơn vị thẩm tra?', maxLength: 40, typedOnly: true, skip: 'Không biết', when: hasReviewer },
    { id: 'tt-chu-tri', group: 'tk', kind: 'text', label: 'Chủ trì thẩm tra', ask: 'Ai là chủ trì thẩm tra thiết kế?', hint: 'Ghi họ tên và mã số chứng chỉ hành nghề của từng người.', maxLength: 160, skip: 'Không biết', when: hasReviewer },

    { id: 'gui-1', group: 'gui', kind: 'text', label: 'Tài liệu 1', ask: 'Tài liệu thứ nhất gửi kèm là gì?', maxLength: 110, isAsked: () => false, fallback: () => 'Bản sao giấy tờ hợp pháp về đất đai' },
    { id: 'gui-2', group: 'gui', kind: 'text', label: 'Tài liệu 2', ask: 'Tài liệu thứ hai gửi kèm là gì?', maxLength: 110, isAsked: () => false, fallback: () => 'Hồ sơ thiết kế xây dựng' },
    { id: 'gui-3', group: 'gui', kind: 'text', label: 'Tài liệu 3', ask: 'Tài liệu thứ ba gửi kèm là gì?', maxLength: 110, isAsked: () => false },
    addresseeQuestion('gui'),
  ],
};
