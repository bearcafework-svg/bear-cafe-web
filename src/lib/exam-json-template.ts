export interface ExamQuestionJsonInput {
  question_text: string;
  image_url?: string | null;
  choices: [string, string, string, string];
  correct_index: 0 | 1 | 2 | 3;
}

export interface ExamSetJsonInput {
  title: string;
  description?: string;
  time_limit_minutes?: number | null;
  pass_percentage?: number;
  shuffle_questions?: boolean;
  shuffle_choices?: boolean;
  questions: ExamQuestionJsonInput[];
}

export type ExamJsonImportMode = 'new_set' | 'append_questions';

export interface ExamJsonValidationResult {
  valid: boolean;
  errors: string[];
  parsedSet?: ExamSetJsonInput;
  parsedQuestions?: ExamQuestionJsonInput[];
}

export const SAMPLE_EXAM_JSON: ExamSetJsonInput = {
  title: 'แบบทดสอบความรู้กฎคอมมูนิตี้ Bear Café',
  description: 'วัดความเข้าใจกฎระเบียบและมารยาทการอยู่ร่วมกันในเซิร์ฟเวอร์',
  time_limit_minutes: 15,
  pass_percentage: 70,
  shuffle_questions: true,
  shuffle_choices: true,
  questions: [
    {
      question_text: 'หากพบสมาชิกทำผิดกฎในห้องแชท ควรดำเนินการอย่างไรเป็นอันดับแรก?',
      image_url: null,
      choices: [
        'ตักเตือนอย่างสุภาพหรือแจ้งทีมงานผ่านระบบรายงาน',
        'โต้เถียงกลับด้วยถ้อยคำรุนแรงทันทีในห้องสาธารณะ',
        'แคปหน้าจอไปประจานในห้องแชทอื่น',
        'เพิกเฉยและชวนเพื่อนมารุมต่อว่า',
      ],
      correct_index: 0,
    },
    {
      question_text: 'ข้อใดคือแนวทางที่ถูกต้องเมื่อต้องการโปรโมทเซิร์ฟเวอร์หรือสินค้าในคอมมูนิตี้?',
      image_url: null,
      choices: [
        'ส่งลิงก์เชิญเข้า DM สมาชิกทุกคนโดยไม่ขออนุญาต',
        'โพสต์เฉพาะในช่องทางหรือระบบที่ทางเซิร์ฟเวอร์กำหนดไว้เท่านั้น',
        'สแปมข้อความเดิมซ้ำ ๆ ในห้องพูดคุยทั่วไป',
        'แท็ก @everyone เพื่อให้ทุกคนเห็นเร็วขึ้น',
      ],
      correct_index: 1,
    },
  ],
};

export const SAMPLE_EXAM_JSON_STRING = JSON.stringify(SAMPLE_EXAM_JSON, null, 2);

export function buildExamAiPromptTemplate(topic = '[ระบุหัวข้อหรือเนื้อหาที่ต้องการออกข้อสอบ]', count = 10): string {
  return `คุณคือผู้เชี่ยวชาญการออกข้อสอบปรนัย 4 ตัวเลือก
กรุณาสร้างชุดข้อสอบเรื่อง: ${topic}
จำนวนทั้งหมด: ${count} ข้อ

ข้อกำหนดเคร่งครัด (ห้ามผิดพลาด):
1. ตอบกลับเป็น JSON ที่ถูกต้องเท่านั้น (ห้ามมีคำอธิบายก่อนหรือหลัง JSON และห้ามมีคอมเมนต์)
2. ทุกคำถามต้องมี "choices" ครบ 4 ตัวเลือกพอดี (Array 4 ช่อง)
3. "correct_index" ต้องเป็นตัวเลข 0, 1, 2 หรือ 3 เท่านั้น (0 = ตัวเลือกที่ 1, 1 = ตัวเลือกที่ 2, 2 = ตัวเลือกที่ 3, 3 = ตัวเลือกที่ 4)
4. กระจายตำแหน่งคำตอบที่ถูกต้องให้หลากหลาย ไม่ซ้ำอยู่ที่ตำแหน่งเดียว
5. "time_limit_minutes" ใส่จำนวนนาที (หรือ null หากไม่จำกัดเวลา), "pass_percentage" ใส่เลข 0-100
6. "image_url" ให้ใส่ null (หรือ URL รูปภาพถ้ามี)

ใช้โครงสร้าง JSON ตามแม่แบบนี้เท่านั้น:
\`\`\`json
${SAMPLE_EXAM_JSON_STRING}
\`\`\``;
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function validateQuestionItem(item: unknown, index: number): { question?: ExamQuestionJsonInput; errors: string[] } {
  const errors: string[] = [];
  const qNum = index + 1;

  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return { errors: [`ข้อที่ ${qNum}: รูปแบบข้อมูลไม่ถูกต้อง (ต้องเป็น Object)`] };
  }

  const obj = item as Record<string, unknown>;
  const questionText = typeof obj.question_text === 'string' ? obj.question_text.trim() : '';
  if (!questionText) {
    errors.push(`ข้อที่ ${qNum}: กรุณาระบุ "question_text" (ข้อความคำถาม)`);
  }

  let imageUrl: string | null = null;
  if (obj.image_url !== undefined && obj.image_url !== null && obj.image_url !== '') {
    if (typeof obj.image_url !== 'string') {
      errors.push(`ข้อที่ ${qNum}: "image_url" ต้องเป็น URL ข้อความหรือ null`);
    } else {
      const trimmedUrl = obj.image_url.trim();
      if (!/^https?:\/\//i.test(trimmedUrl)) {
        errors.push(`ข้อที่ ${qNum}: "image_url" ต้องขึ้นต้นด้วย http:// หรือ https://`);
      } else {
        imageUrl = trimmedUrl;
      }
    }
  }

  if (!Array.isArray(obj.choices) || obj.choices.length !== 4) {
    errors.push(`ข้อที่ ${qNum}: "choices" ต้องเป็น Array ที่มีครบ 4 ตัวเลือกพอดี`);
  }

  const cleanedChoices: string[] = [];
  if (Array.isArray(obj.choices) && obj.choices.length === 4) {
    obj.choices.forEach((choice, cIdx) => {
      const cText = typeof choice === 'string' ? choice.trim() : '';
      if (!cText) {
        errors.push(`ข้อที่ ${qNum}: ตัวเลือกที่ ${cIdx + 1} ห้ามว่าง`);
      }
      cleanedChoices.push(cText);
    });
  }

  const correctIndex = obj.correct_index;
  if (
    typeof correctIndex !== 'number' ||
    !Number.isInteger(correctIndex) ||
    correctIndex < 0 ||
    correctIndex > 3
  ) {
    errors.push(`ข้อที่ ${qNum}: "correct_index" ต้องเป็นตัวเลขจำนวนเต็ม 0, 1, 2 หรือ 3`);
  }

  if (errors.length > 0) {
    return { errors };
  }

  return {
    errors: [],
    question: {
      question_text: questionText,
      image_url: imageUrl,
      choices: cleanedChoices as [string, string, string, string],
      correct_index: correctIndex as 0 | 1 | 2 | 3,
    },
  };
}

export function validateExamJson(rawText: string, mode: ExamJsonImportMode): ExamJsonValidationResult {
  const cleaned = stripJsonCodeFence(rawText);
  if (!cleaned) {
    return { valid: false, errors: ['กรุณาวางข้อความ JSON หรือเลือกไฟล์ .json'] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON';
    return { valid: false, errors: [`รูปแบบ JSON ไม่ถูกต้อง: ${msg}`] };
  }

  const errors: string[] = [];

  if (mode === 'append_questions') {
    const rawQuestions = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).questions)
        ? ((parsed as Record<string, unknown>).questions as unknown[])
        : null;

    if (!rawQuestions || rawQuestions.length === 0) {
      return {
        valid: false,
        errors: ['ไม่พบรายการคำถาม (ต้องเป็น Array ของคำถาม หรือ Object ที่มี "questions": [...])'],
      };
    }

    if (rawQuestions.length > 200) {
      return { valid: false, errors: ['นำเข้าได้สูงสุด 200 ข้อต่อครั้ง'] };
    }

    const validQuestions: ExamQuestionJsonInput[] = [];
    rawQuestions.forEach((item, idx) => {
      const res = validateQuestionItem(item, idx);
      if (res.errors.length > 0) {
        errors.push(...res.errors);
      } else if (res.question) {
        validQuestions.push(res.question);
      }
    });

    return errors.length === 0
      ? { valid: true, errors: [], parsedQuestions: validQuestions }
      : { valid: false, errors };
  }

  // mode === 'new_set'
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      errors: ['โหมดสร้างชุดข้อสอบใหม่ ต้องเป็น JSON Object ที่มี "title" และ "questions"'],
    };
  }

  const obj = parsed as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  if (!title) {
    errors.push('กรุณาระบุ "title" (ชื่อชุดข้อสอบ)');
  }

  const description = typeof obj.description === 'string' ? obj.description.trim() : '';

  let timeLimit: number | null = null;
  if (obj.time_limit_minutes !== undefined && obj.time_limit_minutes !== null && obj.time_limit_minutes !== '') {
    if (
      typeof obj.time_limit_minutes !== 'number' ||
      !Number.isInteger(obj.time_limit_minutes) ||
      obj.time_limit_minutes < 1 ||
      obj.time_limit_minutes > 300
    ) {
      errors.push('"time_limit_minutes" ต้องเป็นตัวเลข 1-300 นาที หรือ null');
    } else {
      timeLimit = obj.time_limit_minutes;
    }
  }

  let passPercentage = 70;
  if (obj.pass_percentage !== undefined && obj.pass_percentage !== null) {
    if (
      typeof obj.pass_percentage !== 'number' ||
      !Number.isInteger(obj.pass_percentage) ||
      obj.pass_percentage < 0 ||
      obj.pass_percentage > 100
    ) {
      errors.push('"pass_percentage" ต้องเป็นตัวเลข 0-100');
    } else {
      passPercentage = obj.pass_percentage;
    }
  }

  const shuffleQuestions = typeof obj.shuffle_questions === 'boolean' ? obj.shuffle_questions : true;
  const shuffleChoices = typeof obj.shuffle_choices === 'boolean' ? obj.shuffle_choices : true;

  if (!Array.isArray(obj.questions) || obj.questions.length === 0) {
    errors.push('กรุณาระบุ "questions" อย่างน้อย 1 ข้อ');
  } else if (obj.questions.length > 200) {
    errors.push('นำเข้าได้สูงสุด 200 ข้อต่อครั้ง');
  }

  const validQuestions: ExamQuestionJsonInput[] = [];
  if (Array.isArray(obj.questions)) {
    obj.questions.forEach((item, idx) => {
      const res = validateQuestionItem(item, idx);
      if (res.errors.length > 0) {
        errors.push(...res.errors);
      } else if (res.question) {
        validQuestions.push(res.question);
      }
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    parsedSet: {
      title,
      description,
      time_limit_minutes: timeLimit,
      pass_percentage: passPercentage,
      shuffle_questions: shuffleQuestions,
      shuffle_choices: shuffleChoices,
      questions: validQuestions,
    },
    parsedQuestions: validQuestions,
  };
}
