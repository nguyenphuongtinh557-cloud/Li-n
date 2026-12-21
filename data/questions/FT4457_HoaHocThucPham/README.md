# BỘ CÂU HỎI TRẮC NGHIỆM - MÔN FT4457

## 📚 THÔNG TIN MÔN HỌC

- **Mã môn:** FT4457
- **Tên môn:** Quản lý Chất lượng và Luật Thực phẩm
- **Lĩnh vực:** Hóa học Thực phẩm
- **Nguồn:** D:\quiz-blueprint\out\hoa-hoc-thuc-pham\final\bank-clean.json
- **Ngày tạo:** 16/12/2026

---

## 📊 THỐNG KÊ

### Bộ câu hỏi mức độ DỄ
- **Tổng số câu:** 503 câu
- **Mức độ:** Dễ (Remember level - Bloom's Taxonomy)
- **Điểm trung bình:** 1-2 điểm/câu
- **Phân loại Bloom:** 100% Remember (Ghi nhớ)

### Quy trình tạo
1. ✅ Trích xuất từ 4 chương giáo trình
2. ✅ Lọc lần 1: Loại bỏ câu trùng cấu trúc (1 câu)
3. ✅ Lọc lần 1: Tách câu tiếng Anh (3 câu)
4. ✅ Lọc lần 2: Loại bỏ câu trùng nghĩa (33 câu)
5. ✅ Lọc cuối: Chỉ giữ câu mức độ Dễ (503/919 câu)

### Chất lượng
- ✅ Không có câu trùng lặp
- ✅ Không có câu trùng nghĩa
- ✅ Đã được thẩm định AI
- ✅ Có giải thích chi tiết

---

## 📁 CÁC FILE

### 1. FT4457_CauHoi_MucDo_De.json (1.5 MB)
**Dùng cho:** Lập trình, API, Import vào hệ thống

**Cấu trúc:**
```json
{
  "meta": {
    "source": "...",
    "total": 503,
    "bloom_distribution": {...}
  },
  "items": [
    {
      "id": "Q001",
      "stem": "Câu hỏi...",
      "options": ["A...", "B...", "C...", "D..."],
      "answerIndex": 2,
      "explanation": "Giải thích...",
      "topic": "Chủ đề...",
      "chapter": "Chương...",
      "bloom": "remember",
      "tier": "de",
      ...
    }
  ]
}
```

### 2. FT4457_CauHoi_MucDo_De.csv (469 KB)
**Dùng cho:** Excel, Google Sheets, phân tích dữ liệu

**Cột:**
- STT, Mã câu, Chương, Chủ đề
- Câu hỏi, Đáp án A-D, Đáp án đúng
- Giải thích, Bloom, Điểm học tập

### 3. FT4457_CauHoi_MucDo_De.md (478 KB)
**Dùng cho:** Đọc, review, in ấn

**Định dạng:**
- Phân nhóm theo chương
- Markdown chuẩn
- Dễ đọc trên GitHub/VS Code

### 4. FT4457_CauHoi_MucDo_De_Moodle.xml (598 KB)
**Dùng cho:** Import vào Moodle hoặc LMS

**Định dạng:** Moodle XML (multichoice)

---

## 🎯 CÁCH SỬ DỤNG

### Trong dự án QLCL này

```javascript
// Import vào JavaScript
import questions from './data/questions/FT4457_HoaHocThucPham/FT4457_CauHoi_MucDo_De.json';

// Lấy ngẫu nhiên 10 câu
function getRandomQuestions(count = 10) {
  const shuffled = [...questions.items].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, count);
}

// Lọc theo chương
function getQuestionsByChapter(chapter) {
  return questions.items.filter(q => q.chapter === chapter);
}

// Lọc theo chủ đề
function getQuestionsByTopic(topic) {
  return questions.items.filter(q => q.topic.includes(topic));
}
```

### Import vào Moodle

1. Vào Course → Question bank → Import
2. Chọn "Moodle XML format"
3. Upload file `FT4457_CauHoi_MucDo_De_Moodle.xml`
4. Import và review

### Sử dụng Excel/Google Sheets

1. Mở file `FT4457_CauHoi_MucDo_De.csv`
2. Encoding: UTF-8 with BOM
3. Delimiter: Comma (,)

---

## 📋 MẪU CÂU HỎI

### Ví dụ 1 (Remember)
**Q001:** Bên cạnh việc xác định thành phần, chất lượng thực phẩm còn phụ thuộc trực tiếp vào yếu tố nào sau đây?

A. Tốc độ phản ứng hóa học và khối lượng riêng của sản phẩm  
B. Hàm lượng nước tự do và nhiệt độ bảo quản trong kho lạnh  
**C. Cấu trúc, trạng thái và sự tương tác giữa các cấu tử** ✓  
D. Phương pháp phân tích và thiết bị đo lường trong phòng thí nghiệm

**Giải thích:** Đáp án đúng dựa trực tiếp vào câu ghi nhớ trong tài liệu...

---

## 🔄 CẬP NHẬT

### Version 1.0 (16/12/2026)
- ✅ Tạo bộ 503 câu dễ
- ✅ Xuất 4 định dạng: JSON, CSV, MD, XML
- ✅ Upload vào dự án QLCL

### Lịch sử lọc
- **Ban đầu:** 956 câu (bank-clean.json)
- **Lọc lần 1:** 952 câu (loại trùng cấu trúc + tiếng Anh)
- **Lọc lần 2:** 919 câu (loại trùng nghĩa semantic)
- **Lọc cuối:** 503 câu dễ (chỉ tier="de")

---

## 📞 HỖ TRỢ

Nếu cần:
- Thêm câu khó/trung bình
- Chỉnh sửa format
- Export sang định dạng khác
- Tích hợp vào hệ thống

Liên hệ hoặc xem script tại: `c:\Users\ASUS\Downloads\thoai2\`

---

**Tạo bởi:** AI Script + Manual Review  
**Công cụ:** quiz-blueprint + Python + PowerShell  
**Chất lượng:** ⭐⭐⭐⭐⭐ (Đã qua 2 lần lọc)
