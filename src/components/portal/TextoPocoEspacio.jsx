export default function TextoPocoEspacio({ libre, total }) {
  return (
    <>
      <strong>Google Drive is running out of space:</strong> {libre} free of {total} (less than 15%). Buy more storage before it fills up.
    </>
  )
}
