# HƯỚNG DẪN TÍCH HỢP CÂU HỎI FT4457 VÀO HỆ THỐNG

## 🎯 MỤC TIÊU
Thêm 503 câu hỏi mức độ Dễ của môn FT4457 (Hóa học Thực phẩm) vào ngân hàng câu hỏi hệ thống FTECA/QLCL.

---

## 📁 FILE ĐÃ CÓ

### 1. File seed đã chuyển đổi
✅ **`FT4457_seed_questions.js`** - Định dạng JavaScript ES6  
✅ **`FT4457_seed_questions.json`** - Định dạng JSON

### 2. Cấu trúc dữ liệu
```javascript
{
  "chapter": "Toàn bài",           // Chương
  "q": "Câu hỏi...",               // Câu hỏi
  "options": ["A", "B", "C", "D"], // 4 đáp án
  "correct": 2,                     // Index đáp án đúng (0-3)
  "exp": "Giải thích...",          // Giải thích
  "id": "Q001",                     // Mã câu hỏi
  "topic": "Chủ đề...",            // Chủ đề
  "bloom": "remember",              // Bloom level
  "difficulty": 1,                  // Độ khó: 1=Dễ
  "subject": "FT4457",             // Mã môn
  "subjectName": "Hóa học thực phẩm" // Tên môn
}
```

---

## 🔧 CÁCH TÍCH HỢP

### Phương án 1: Merge vào file seed hiện tại

**File cần sửa:** `D:\QLCL\QLCLdataseed_questions.js`

```javascript
// 1. Import câu hỏi FT4457
import { FT4457_QUESTIONS } from './data/questions/FT4457_HoaHocThucPham/FT4457_seed_questions.js';

// 2. Merge vào SEED_QUESTIONS hiện tại
export const SEED_QUESTIONS = [
  // ... câu hỏi cũ ...
  
  // Thêm câu hỏi FT4457
  ...FT4457_QUESTIONS
];
```

### Phương án 2: Load động theo môn học

**Tạo file:** `D:\QLCL\lib\questionLoader.js`

```javascript
// Map môn học -> file câu hỏi
const QUESTION_SOURCES = {
  'FT4457': () => import('./data/questions/FT4457_HoaHocThucPham/FT4457_seed_questions.js'),
  // Thêm môn khác...
};

export async function loadQuestionsBySubject(subjectCode) {
  const loader = QUESTION_SOURCES[subjectCode];
  if (!loader) {
    throw new Error(`Không tìm thấy câu hỏi cho môn ${subjectCode}`);
  }
  
  const module = await loader();
  return module.FT4457_QUESTIONS || module.default;
}

// Sử dụng
const questions = await loadQuestionsBySubject('FT4457');
```

### Phương án 3: API endpoint

**Tạo file:** `D:\QLCL\api\questions\[subject].js` (Vercel serverless)

```javascript
import { readFileSync } from 'fs';
import { join } from 'path';

export default function handler(req, res) {
  const { subject } = req.query;
  
  if (subject === 'FT4457') {
    const dataPath = join(process.cwd(), 'data/questions/FT4457_HoaHocThucPham/FT4457_seed_questions.json');
    const questions = JSON.parse(readFileSync(dataPath, 'utf8'));
    
    return res.status(200).json({
      subject: 'FT4457',
      subjectName: 'Hóa học thực phẩm',
      total: questions.length,
      questions
    });
  }
  
  return res.status(404).json({ error: 'Môn học không tồn tại' });
}

// Gọi từ frontend:
// fetch('/api/questions/FT4457')
```

---

## 🚀 BƯỚC THỰC HIỆN NHANH

### Cách 1: Merge trực tiếp (Nhanh nhất)

```bash
# 1. Backup file gốc
cp D:\QLCL\QLCLdataseed_questions.js D:\QLCL\QLCLdataseed_questions.js.backup

# 2. Thêm import ở đầu file
# Dòng 1 của QLCLdataseed_questions.js:
import { FT4457_QUESTIONS } from './data/questions/FT4457_HoaHocThucPham/FT4457_seed_questions.js';

# 3. Thêm vào cuối mảng SEED_QUESTIONS
// Dòng cuối cùng trước dấu ];
...FT4457_QUESTIONS

# 4. Restart server
npm run dev
```

### Cách 2: Script tự động

**Tạo file:** `D:\QLCL\scripts\merge_ft4457_questions.js`

```javascript
import { readFileSync, writeFileSync } from 'fs';

// Đọc file gốc
const seedPath = 'D:/QLCL/QLCLdataseed_questions.js';
let content = readFileSync(seedPath, 'utf8');

// Thêm import
const importLine = "import { FT4457_QUESTIONS } from './data/questions/FT4457_HoaHocThucPham/FT4457_seed_questions.js';\n";
if (!content.includes('FT4457_QUESTIONS')) {
  content = importLine + content;
}

// Thêm vào mảng
if (!content.includes('...FT4457_QUESTIONS')) {
  content = content.replace(
    /export const SEED_QUESTIONS = \[/,
    'export const SEED_QUESTIONS = [\n  ...FT4457_QUESTIONS,\n'
  );
}

// Lưu lại
writeFileSync(seedPath, content, 'utf8');
console.log('✓ Đã merge 503 câu FT4457 vào SEED_QUESTIONS');
```

Chạy:
```bash
node D:\QLCL\scripts\merge_ft4457_questions.js
```

---

## ✅ KIỂM TRA SAU KHI TÍCH HỢP

1. **Restart server:**
   ```bash
   cd D:\QLCL
   npm run dev
   ```

2. **Truy cập:** `http://localhost:3200/ngan-hang-cau-hoi/FT4457`

3. **Kiểm tra:**
   - Số câu hiển thị: 503 câu
   - Filter "Mức độ Dễ" hoạt động
   - Click vào 1 câu xem chi tiết
   - Giải thích hiển thị đúng

4. **Console log:**
   ```javascript
   console.log('Tổng câu FT4457:', SEED_QUESTIONS.filter(q => q.subject === 'FT4457').length);
   // Expected: 503
   ```

---

## 🐛 TROUBLESHOOTING

### Lỗi: "Cannot find module"
```bash
# Kiểm tra đường dẫn tương đối
# Nếu file import ở D:\QLCL\QLCLdataseed_questions.js
# Thì đường dẫn đúng là:
'./data/questions/FT4457_HoaHocThucPham/FT4457_seed_questions.js'
```

### Lỗi: "Không tìm thấy câu hỏi"
```javascript
// Kiểm tra subject code khớp
console.log(SEED_QUESTIONS.filter(q => q.subject).map(q => q.subject));
// Phải có 'FT4457'
```

### Lỗi: Hiển thị sai tiếng Việt
```javascript
// Đảm bảo file .js dùng encoding UTF-8
// VS Code: File > Save with Encoding > UTF-8
```

---

## 📊 DỰ KIẾN KẾT QUẢ

Sau khi tích hợp thành công:

```
TRƯỚC:  "Không tìm thấy câu hỏi" (0 câu)
         ↓
SAU:    "Hiển thị 503 câu" ✅
```

**Giao diện sẽ hiển thị:**
- 📚 Tổng: 503 câu
- 📊 Độ khó: 100% Dễ (difficulty: 1)
- 🎯 Bloom: 100% Remember
- 📖 Có giải thích chi tiết cho mỗi câu

---

## 💡 GỢI Ý THÊM

### Phân chia theo chương
Nếu muốn phân chia rõ hơn, chỉnh sửa field `chapter` trong file JSON:

```python
# Script: update_chapters.py
import json

with open('FT4457_seed_questions.json', 'r', encoding='utf-8') as f:
    questions = json.load(f)

# Map topic → chapter number
topic_to_chapter = {
    'Thực phẩm là hệ có tổ chức': 1,
    'Phạm vi nghiên cứu': 1,
    'Nước trong thực phẩm': 2,
    # ... mapping khác
}

for q in questions:
    topic = q.get('topic', '')
    q['chapter'] = topic_to_chapter.get(topic, 'Toàn bài')

# Lưu lại...
```

---

## 📞 HỖ TRỢ

Nếu gặp vấn đề:
1. Check file: `D:\QLCL\data\questions\FT4457_HoaHocThucPham\FT4457_seed_questions.js`
2. Xem log: `D:\QLCL\qlcl-run.log`
3. Test API: Postman → `GET /api/questions/FT4457`

**File liên quan:**
- Seed gốc: `D:\QLCL\QLCLdataseed_questions.js`
- Câu hỏi FT4457: `D:\QLCL\data\questions\FT4457_HoaHocThucPham\`
- Scripts: `c:\Users\ASUS\Downloads\thoai2\`
