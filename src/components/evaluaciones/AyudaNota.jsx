import Ayuda, { Paso } from '../ui/Ayuda'
import TutorialSpark from './TutorialSpark'

// Guía corta para el docente según el componente que está calificando. Los textos se cambian solo aquí.
const GUIAS = {
  test: [
    <>Open <strong>SPARK</strong> and look for the student’s test.</>,
    <>Type here the <strong>same grade (0–100)</strong> the student got in SPARK.</>,
    <>Save and then <strong>publish</strong>: until then the student does not see it.</>,
  ],
  spark: [
    <>The activity is assigned and done in <strong>SPARK</strong>, not here.</>,
    <>Copy the student’s grade from SPARK and type it <strong>(0–100)</strong>.</>,
    <>Save and publish.</>,
  ],
  writing: [
    <>First assign the exam: <strong>Activities → Assign exercise → Writing Assessment</strong> → choose <strong>this module</strong>.</>,
    <>When students submit it, open it in <strong>Activities</strong> and grade <strong>Task 1 and Task 2</strong> with the rubric.</>,
    <>Check the total here and <strong>publish</strong>.</>,
  ],
  project: [
    <>You will find the project in your <strong>class Drive</strong>.</>,
    <>Review the student’s work and grade <strong>every criterion</strong> of the rubric.</>,
    <>Save and publish.</>,
  ],
  speaking: [<>Listen to the student and grade <strong>every criterion</strong>.</>, <>Save and publish.</>],
  formative: [
    <>Assign the activities in <strong>Activities → Assign exercise → Formative</strong> → choose the <strong>module</strong> and the <strong>unit</strong> (Reading, Writing, Speaking…). Their grades arrive here automatically; you only review Writing and Speaking.</>,
    <><strong>SPARK Homework</strong>: assign it in <strong>SPARK</strong> and copy the grade here (0–100).</>,
    <>If an element has no activity in the platform, type its grade by hand.</>,
    <>When the <strong>5 elements</strong> of a unit are complete, the unit is published by itself.</>,
  ],
}

// En el Formative el tutorial va junto al campo «SPARK Homework».
const TUTORIAL = { test: 'test', spark: 'tarea' }

export default function AyudaNota({ tipo }) {
  const pasos = GUIAS[tipo]
  if (!pasos) return null
  return (
    <div>
      {TUTORIAL[tipo] && (
        <p className="mb-2">
          <TutorialSpark tipo={TUTORIAL[tipo]} />
        </p>
      )}
      <Ayuda key={tipo} id={`nota-${tipo}`} titulo="How to grade this">
        {pasos.map((texto, i) => (
          <Paso key={i} n={i + 1}>
            {texto}
          </Paso>
        ))}
      </Ayuda>
    </div>
  )
}
