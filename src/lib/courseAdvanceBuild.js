// Generador del Course Advance estándar grupal (120 h por nivel). Es la versión pura del generador de diseño
// «Course Advance.dc.html»: devuelve la lista de clases con su contenido; no toca la base de datos.
// Solo cubre clases grupales de 60, 90, 120 y 180 minutos (las de los PDFs de Drive). Las particulares no usan esto.

const pad = (n) => String(n).padStart(2, '0')

export const NIVELES = [
  { id: 'functional', en: 'Functional', cycles: [0] },
  { id: 'basic', en: 'Basic', cycles: [1, 2] },
  { id: 'intermediate', en: 'Intermediate', cycles: [3, 4] },
  { id: 'upper', en: 'Upper Intermediate', cycles: [5, 6] },
  { id: 'advanced', en: 'Advanced', cycles: [7, 8] },
  { id: 'proficient', en: 'Proficient', cycles: [9, 10] },
  { id: 'master', en: 'Master', cycles: [11, 12] },
]
const WT = 35 // minutos del Writing Test

// Clases por semana según la duración (como en los PDFs).
export const CLASES_SEMANA = { 60: 5, 90: 3, 120: 3, 180: 2 }

const INTRO = [
  ['Teacher and student introductions (Google Slides)', 'Syllabus presentation'],
  ['Student Handbook presentation', 'Academic Calendar presentation + key dates'],
  ['Platform walkthrough: Spark and Classroom', 'In-Class Practice and Diagnostic Assessment'],
]
const GS = 'Teacher and student introductions (Google Slides)'
const KICKOFF = [GS, 'Syllabus presentation', 'Student Handbook presentation', 'Platforms and Academic Calendar reminder', 'Level entry diagnostic activities']
const RCN =
  "(Use part of this session to review each student's report card from the Assessment File. In group classes, meet with students individually in breakout rooms to discuss their performance, share teacher comments, and answer questions. Manage the available time to ensure every student receives individual feedback.)"
const U1 = ['Lesson A', 'Lesson B', 'Lesson C', 'Lesson D', 'Lesson E', 'Video Journal', 'Conversation Club', 'Workshop']
const AP60 = [['Lesson A', 'Lesson B (part 1)'], ['Lesson B (part 2)', 'Lesson C (part 1)'], ['Lesson C (part 2)', 'Lesson D (part 1)'], ['Lesson D (part 2)', 'Lesson E', 'Video Journal'], ['Conversation Club', 'Workshop']]
const ACC90 = [
  [[0, ['Lesson A', 'Lesson B', 'Lesson C (part 1)']]], [[0, ['Lesson C (part 2)', 'Lesson D', 'Lesson E']]], [[0, ['Video Journal', 'Conversation Club']]],
  [[0, ['Workshop']], [1, ['Lesson A', 'Lesson B (part 1)']]], [[1, ['Lesson B (part 2)', 'Lesson C', 'Lesson D (part 1)']]], [[1, ['Lesson D (part 2)', 'Lesson E', 'Video Journal']]],
  [[1, ['Conversation Club', 'Workshop']], [2, ['Lesson A (part 1)']]], [[2, ['Lesson A (part 2)', 'Lesson B', 'Lesson C (part 1)']]], [[2, ['Lesson C (part 2)', 'Lesson D', 'Lesson E']]], [[2, ['Video Journal', 'Conversation Club', 'Workshop']]],
]
const ACC180 = [
  [[0, ['Lesson A', 'Lesson B', 'Lesson C', 'Lesson D', 'Lesson E (part 1)']]],
  [[0, ['Lesson E (part 2)', 'Video Journal', 'Conversation Club', 'Workshop']], [1, ['Lesson A', 'Lesson B (part 1)']]],
  [[1, ['Lesson B (part 2)', 'Lesson C', 'Lesson D', 'Lesson E', 'Video Journal']]],
  [[1, ['Conversation Club', 'Workshop']], [2, ['Lesson A', 'Lesson B', 'Lesson C (part 1)']]],
  [[2, ['Lesson C (part 2)', 'Lesson D', 'Lesson E', 'Video Journal', 'Conversation Club', 'Workshop']]],
]
const STD90 = [
  [[0, ['Lesson A', 'Lesson B (part 1)']]], [[0, ['Lesson B (part 2)', 'Lesson C (part 1)']]], [[0, ['Lesson C (part 2)', 'Lesson D (part 1)']]],
  [[0, ['Lesson D (part 2)', 'Lesson E']]], [[0, ['Video Journal', 'Conversation Club']]], [[0, ['Workshop']], [1, ['Lesson A (part 1)']]],
  [[1, ['Lesson A (part 2)', 'Lesson B', 'Lesson C (part 1)']]], [[1, ['Lesson C (part 2)', 'Lesson D (part 1)']]], [[1, ['Lesson D (part 2)', 'Lesson E']]],
  [[1, ['Video Journal', 'Conversation Club']]], [[1, ['Workshop']], [2, ['Lesson A (part 1)']]], [[2, ['Lesson A (part 2)', 'Lesson B (part 1)']]],
  [[2, ['Lesson B (part 2)', 'Lesson C (part 1)']]], [[2, ['Lesson C (part 2)', 'Lesson D']]], [[2, ['Lesson E', 'Video Journal']]], [[2, ['Conversation Club', 'Workshop']]],
]

// Genera las clases de un nivel. `min` = minutos por clase (60, 90, 120 o 180); `tipo` = 'nuevo' | 'continuo'; `grupo` = 'small' (2–4) | 'large' (5–8).
// Devuelve null si la duración no tiene Course Advance.
// `desdeCiclo` / `hastaCiclo` = ciclos que cubre el salón. Si arranca en el segundo del nivel el temario empieza en su primera unidad (7, 13…);
// si termina en el primero, se corta ahí (sin Boost Week ni examen final, que cierran el nivel). La introducción es solo para alumnos nuevos.
export function generarCourseAdvance({ nivel, min, tipo = 'nuevo', grupo = 'large', desdeCiclo = null, hastaCiclo = null, privado = false }) {
  const L = NIVELES.find((n) => n.id === nivel)
  const per = CLASES_SEMANA[min]
  if (!L || !per) return null
  if (privado && L.id === 'functional') return null // el curso acelerado privado no existe para Funcional
  const d = min
  const stype = tipo === 'continuo' ? 'cont' : 'new'
  const proj = privado ? 15 : grupo === 'small' ? 25 : 30
  const two = L.cycles.length > 1
  const lvId = L.id
  const evalN = Math.ceil((45 + WT) / d)
  const cyc = (m) => pad(two ? L.cycles[m < 2 ? 0 : 1] : L.cycles[0])
  const ses = []
  const introAll = INTRO.flat()
  const introSes =
    !privado && d === 90
      ? lvId === 'functional' || stype !== 'cont'
        ? [[GS, 'Syllabus presentation'], ['Student Handbook presentation', 'Academic Calendar presentation + key dates', 'In-Class Practice and Diagnostic Assessment'], ['Platform walkthrough: Spark and Classroom', 'In-Class Practice and Diagnostic Assessment']]
        : [[GS, 'Syllabus presentation', 'Student Handbook presentation'], ['Academic Calendar presentation + key dates', 'Platform walkthrough: Spark and Classroom', 'In-Class Practice and Diagnostic Assessment']]
      : d === 180
        ? [stype === 'cont' ? KICKOFF : [GS, ...introAll.filter((t) => t !== 'Presentation (Canva slides)')]]
        : d === 120 && privado
          ? [introAll]
          : d > 60
            ? [introAll.slice(0, 3), introAll.slice(3)]
            : INTRO
  introSes.forEach((ls, i) =>
    ses.push({
      kind: 'intro',
      lines: ls.map((t) => ({ t, fw: 400 })),
      section: i === 0
        ? d === 180 && stype === 'cont'
          ? { title: 'Level Kick-off', sub: `CYCLE ${cyc(0)} · INTRO MODULE · CONTINUING STUDENTS` }
          : { title: 'Introduction', sub: `CYCLE ${cyc(0)} · INTRO MODULE · ${introSes.length} INTRODUCTORY ${introSes.length > 1 ? 'CLASSES' : 'CLASS'}${d === 180 || (!privado && d === 90) ? (stype === 'cont' && lvId !== 'functional' && d === 90 ? ' · CONTINUING STUDENTS' : ' · NEW STUDENTS') : ''}` }
        : null,
    }),
  )

  let shownU = 0
  const unitSection = (u, m) => ({ title: `Unit ${pad(u)}`, sub: `CYCLE ${cyc(m)} · MODULE ${pad(m + 1)}${u % 3 === 0 ? ' · CLOSES WITH PROJECT, MODULE TEST AND WRITING TEST' : ''}` })
  const finalModulo = (m) => {
    if (two && m === 1) {
      ses[ses.length - 1].note = `Cycle ${cyc(0)} Final Module — Report Card Delivery`
      ses[ses.length - 1].noteSub = '(Teachers must inform the advisor when it is ready)'
    }
  }
  let inicioSegundoCiclo = ses.length
  for (let m = 0; m < 4; m++) {
    if (m === 2) inicioSegundoCiclo = ses.length
    if ((privado && (d === 180 || d === 90)) || (!privado && d === 90)) {
      ;(privado ? (d === 90 ? ACC90 : ACC180) : STD90).forEach((cl) => {
        const groups = cl.map(([k, acts]) => ({ u: m * 3 + k + 1, acts }))
        const newU = groups.find((g) => g.u > shownU)
        let section = null
        if (newU) { shownU = newU.u; section = unitSection(newU.u, m) }
        const mixed = groups.length > 1
        ses.push({ kind: 'unit', units: groups.map((g) => g.u), section, lines: groups.flatMap((g) => g.acts.map((t, i) => ({ t: (mixed && i === 0 ? `Unit ${pad(g.u)} · ` : '') + t, fw: 400 }))) })
      })
    } else if (privado) {
      // Acelerado privado a 60 o 120 min: cada unidad en 5 bloques (AP60); a 120 min se juntan de dos en dos y se completa con un repaso.
      const slots = []
      for (let k = 0; k < 3; k++) AP60.forEach((acts) => slots.push({ u: m * 3 + k + 1, acts }))
      const cls = []
      if (d === 120) {
        if (slots.length % 2) slots.push({ u: 0, acts: ['Units Feedback / Reinforcement'] })
        for (let i = 0; i < slots.length; i += 2) cls.push([slots[i], slots[i + 1]])
      } else slots.forEach((x) => cls.push([x]))
      cls.forEach((parts) => {
        const groups = []
        parts.forEach((p) => {
          const g = groups[groups.length - 1]
          if (g && g.u === p.u) g.acts.push(...p.acts)
          else groups.push({ u: p.u, acts: [...p.acts] })
        })
        const newU = groups.find((g) => g.u && g.u > shownU)
        let section = null
        if (newU) { shownU = newU.u; section = unitSection(newU.u, m) }
        const mixed = groups.length > 1
        if (d === 120) {
          groups.forEach((g) => {
            const out = []
            g.acts.forEach((t) => {
              const mt = t.match(/^(.*) \(part 2\)$/)
              if (mt && out.length && out[out.length - 1] === `${mt[1]} (part 1)`) out[out.length - 1] = mt[1]
              else out.push(t)
            })
            g.acts = out
          })
        }
        ses.push({ kind: 'unit', units: groups.map((g) => g.u).filter(Boolean), section, lines: groups.flatMap((g) => g.acts.map((t, i) => ({ t: (mixed && g.u && i === 0 ? `Unit ${pad(g.u)} · ` : '') + t, fw: 400 }))) })
      })
    } else if (d === 60) {
      for (let k = 0; k < 3; k++) {
        const u = m * 3 + k + 1
        U1.forEach((t, i) => ses.push({ kind: 'unit', units: [u], lines: [{ t, fw: 400 }], section: i === 0 ? unitSection(u, m) : null }))
      }
    } else {
      const segs = []
      for (let k = 0; k < 3; k++) U1.forEach((t) => segs.push({ u: m * 3 + k + 1, t, min: 60 }))
      const packed = []
      let cur = null
      let room = 0
      segs.forEach((sg) => {
        let left = sg.min
        let part = 0
        const split = sg.min > room && room > 0 && room < d
        while (left > 0) {
          if (room <= 0) { cur = []; packed.push(cur); room = d }
          const t = Math.min(left, room)
          part++
          cur.push({ u: sg.u, t: sg.t, part: split || part > 1 ? part : 0 })
          left -= t
          room -= t
        }
      })
      packed.forEach((parts) => {
        const groups = []
        parts.forEach((p) => {
          const g = groups[groups.length - 1]
          const lab = p.part ? `${p.t} (part ${p.part})` : p.t
          if (g && g.u === p.u) g.acts.push(lab)
          else groups.push({ u: p.u, acts: [lab] })
        })
        const newU = groups.find((g) => g.u > shownU)
        let section = null
        if (newU) { shownU = newU.u; section = unitSection(newU.u, m) }
        const mixed = groups.length > 1
        ses.push({ kind: 'unit', units: groups.map((g) => g.u), section, lines: groups.flatMap((g) => g.acts.map((t, i) => ({ t: (mixed && i === 0 ? `Unit ${pad(g.u)} · ` : '') + t, fw: 400 }))) })
      })
    }

    const lu = pad(m * 3 + 3)
    const cycEnd = two ? m === 1 || m === 3 : m === 3
    const ln = (t, mn, fw = 700) => ({ t, fw, m: `${mn} min` })
    const closing = { title: `Module ${pad(m + 1)} Closing`, sub: `CYCLE ${cyc(m)} · MODULE ${pad(m + 1)} · PROJECT, UNITS REVIEW, MODULE TEST, WRITING TEST, MODULE REVIEW SESSION` }
    if (d === 180) {
      const ur = (privado ? (cycEnd ? 40 : 45) : cycEnd ? 50 : 55) - proj
      const mr = privado ? (cycEnd ? 50 : 45) : cycEnd ? 40 : 35
      ses.push({ kind: 'project', lines: [ln(`PROJECT ${m + 1} (Units ${pad(m * 3 + 1)}-${lu})`, proj), ln(`UNITS REVIEW ${m + 1} — review before Module Test ${m + 1}`, ur), ln(`MODULE TEST ${m + 1} (SPARK)`, 45), ln(`WRITING TEST ${m + 1}`, WT), ln(`MODULE REVIEW SESSION ${m + 1}`, mr), ...(cycEnd ? [{ t: RCN, fw: 400 }] : [])], section: closing })
      finalModulo(m)
      continue
    }
    if (d > 60) {
      const P = `PROJECT ${m + 1} (Units ${pad(m * 3 + 1)}-${lu})`
      const UR = `UNITS REVIEW ${m + 1} — review before Module Test ${m + 1}`
      const MT = `MODULE TEST ${m + 1} (SPARK)`
      const WTt = `WRITING TEST ${m + 1}`
      const MR = `MODULE REVIEW SESSION ${m + 1}`
      const FBt = 'Units Feedback / Reinforcement'
      const MRN = cycEnd ? [{ t: RCN, fw: 400 }] : []
      const longClose = !privado && d === 90 && (lvId === 'functional' ? m === 3 : m === 1 || m === 3)
      const C = longClose
        ? [[ln(P, proj), ln(UR, 90 - proj)], [ln(MT, 45), ln(WTt, WT), ln(FBt, 45 - WT, 400)], [ln(MR, 90), ...MRN]]
        : d === 120
          ? [[ln(P, proj), ln(UR, 60 - proj), ln(MT, 45), ln(FBt, 15, 400)], [ln(WTt, WT), ln(FBt, 60 - WT, 400), ln(MR, 60), ...MRN]]
          : [[ln(P, proj), ln(UR, 45 - proj), ln(MT, 45)], [ln(WTt, WT), ln(FBt, 45 - WT, 400), ln(MR, 45), ...MRN]]
      C.forEach((lines, i) => ses.push({ kind: i === 0 ? 'project' : 'eval', lines, section: i === 0 ? closing : null }))
      finalModulo(m)
      continue
    }
    // 60 min: sesión extra de proyecto, evaluación(es) y repaso del módulo.
    ses.push({ kind: 'project', lines: [ln(`PROJECT ${m + 1} (Units ${pad(m * 3 + 1)}-${lu})`, proj), ln(`UNITS REVIEW ${m + 1} — review before Module Test ${m + 1}`, d - proj)], section: { title: `Project & Units Review ${pad(m + 1)}`, sub: `CYCLE ${cyc(m)} · MODULE ${pad(m + 1)} · EXTRA SESSION, OUTSIDE UNIT HOURS` } })
    const evSec = { title: `Evaluation ${pad(m + 1)}`, sub: `CYCLE ${cyc(m)} · MODULE ${pad(m + 1)} · MODULE TEST AND WRITING TEST` }
    const MT = ln(`MODULE TEST ${m + 1} (SPARK)`, 45)
    const WTl = ln(`WRITING TEST ${m + 1}`, WT)
    const FB = (n) => (n > 0 ? [{ t: 'Units Feedback / Reinforcement', fw: 400, m: `${n} min` }] : [])
    const evs = evalN === 1 ? [[MT, WTl, ...FB(d - 45 - WT)]] : [[MT, ...FB(d - 45)], [WTl, ...FB(d - WT)]]
    evs.forEach((lines, i) => ses.push({ kind: 'eval', lines, section: i === 0 ? evSec : null }))
    ses.push({ kind: 'rc', lines: [{ t: `MODULE REVIEW SESSION ${m + 1}`, fw: 700 }, ...(cycEnd ? [{ t: RCN, fw: 400 }] : [])], section: { title: `Module Review Session ${pad(m + 1)}`, sub: `CYCLE ${cyc(m)} · MODULE ${pad(m + 1)} · END OF MODULE` } })
    finalModulo(m)
  }

  const cortaPrimero = two && hastaCiclo != null && Number(hastaCiclo) === L.cycles[0]
  if (cortaPrimero) ses.length = inicioSegundoCiclo
  if (two && desdeCiclo != null && Number(desdeCiclo) === L.cycles[1]) ses.splice(introSes.length, inicioSegundoCiclo - introSes.length)
  if (stype === 'cont') ses.splice(0, introSes.length)

  // Boost Week y cierre del nivel.
  if (!cortaPrimero) {
    for (let i = 0; i < per; i++) ses.push({ kind: 'final', lines: [{ t: 'Remediation & Enrichment Session', fw: 700 }], section: i === 0 ? { title: 'Boost Week', sub: `CYCLE ${cyc(3)} · FINAL MODULE · ${per} SESSIONS` } : null })
    const reportCard = { note: 'Report Card and grades chart published in Classroom within 48 hours', noteSub: '(Teachers must inform the advisor when it is ready)' }
    const breakout = { t: '(The instructor will host individual breakout rooms to guide students through their results, providing feedback on strengths and areas for growth)', fw: 400 }
    const finalSec = { title: 'Final Remediation Exam + Review and Feedback', sub: `CYCLE ${cyc(3)} · FINAL MODULE` }
    if (d === 180) {
      ses.push({ kind: 'final', dur: privado ? 90 : 180, lines: [{ t: 'Final Remediation Exam', fw: 700, m: '45 min' }, { t: 'Review and Feedback: Grade Reports and Academic Progress', fw: 700, m: `${privado ? 45 : 125} min` }, breakout], section: finalSec, ...reportCard })
    } else if (d > 60) {
      ses.push({ kind: 'final', lines: [{ t: 'Final Remediation Exam', fw: 700, m: '45 min' }, ...(d === 120 ? [{ t: 'Units Feedback / Reinforcement', fw: 400, m: '15 min' }] : []), { t: 'Review and Feedback: Grade Reports and Academic Progress', fw: 700, m: `${d === 120 ? 60 : 45} min` }, breakout], section: finalSec, ...reportCard })
    } else {
      ses.push({ kind: 'final', lines: [{ t: 'Final Remediation Exam', fw: 700, m: '45 min' }], section: { title: 'Final Remediation Exam', sub: `CYCLE ${cyc(3)} · FINAL MODULE` }, ...reportCard })
      ses.push({ kind: 'final', lines: [{ t: 'Review and Feedback: Grade Reports and Academic Progress', fw: 700 }, breakout], section: { title: 'Review and Feedback', sub: `CYCLE ${cyc(3)} · FINAL MODULE` } })
    }
  }

  // Encabezado de cada clase: «Unit 02» si trabaja una sola unidad; si no, el título de su sección (Module Closing, Boost Week…).
  let ultimaSeccion = ''
  ses.forEach((s) => {
    if (s.section) ultimaSeccion = s.section.title
    s.titulo = s.kind === 'unit' ? (s.units.length === 1 ? `Unit ${pad(s.units[0])}` : '') : ultimaSeccion
  })

  const horasTxt = { 60: '1h', 90: '1h30', 120: '2h', 180: '3h' }
  // Filas para mostrar: meses, secciones, clases y avisos (semana de receso).
  const filas = []
  let month = 0
  ses.forEach((s, i) => {
    const wk = Math.floor(i / per) + 1
    const mo = Math.floor((wk - 1) / 4) + 1
    if (mo !== month) { month = mo; filas.push({ tipo: 'mes', text: `MONTH ${pad(mo)}` }) }
    if (s.section) filas.push({ tipo: 'seccion', ...s.section })
    const dur = s.dur || d
    filas.push({ tipo: 'clase', numero: i + 1, semana: wk, lines: s.lines, kind: s.kind, min: horasTxt[dur], minSub: dur === 180 ? "incl. 10′ break" : '' })
    if (s.note) filas.push({ tipo: 'nota', text: s.note, sub: s.noteSub || '' })
    if (s.note && /Report Card Delivery/.test(s.note)) filas.push({ tipo: 'nota', text: 'RECESS WEEK — No classes', sub: 'One-week break between cycles. Not included in the total weeks.' })
    if (i === ses.length - 1 && !/Report Card Delivery/.test(s.note || '')) filas.push({ tipo: 'nota', text: 'RECESS WEEK — No classes', sub: 'One-week break before the next level. Not included in the total weeks.' })
  })

  const horas = ses.reduce((t, x) => t + (x.dur || d), 0) / 60
  return {
    clases: ses,
    filas,
    titulo: `${L.en} Level — ${two ? `Cycles ${cyc(0)} and ${cyc(2)}` : `Cycle ${cyc(0)}`}`,
    semanas: Math.ceil(ses.length / per),
    horas,
    minutos: d,
    modalidad: privado ? 'Accelerated · Private 1 to 1' : 'Standard · Group',
    porSemana: per,
    evaluaciones: { proyecto: proj, moduleTest: 45, writing: WT },
  }
}
