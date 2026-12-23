// Viaje de ejemplo. El alojamiento y el plan son inventados.
export const demoTrip = {
  id: 'ejemplo-venecia',
  name: 'Venecia',
  city: 'Venecia, Italia',
  start: '2027-03-12',
  end: '2027-03-14',
  center: [12.3358, 45.4371],
  days: [
    { notes: 'Día de llegada. Pasear sin prisa y perderse por las calles.' },
    { notes: 'San Marcos temprano, antes de que se llene.' },
    { notes: 'Día de islas en vaporetto.' },
  ],
  places: [
    { id: 'estacion', wiki: 'Q801567', name: 'Estación Santa Lucia', type: 'move', lat: 45.4411, lng: 12.321, day: 1, time: '12:00', notes: 'Al salir ya se ve el Gran Canal.' },
    { id: 'hotel', name: 'Alojamiento de ejemplo', type: 'stay', lat: 45.4437, lng: 12.329, day: 1, time: '13:00', notes: 'Cámbialo por vuestro hotel.' },
    { id: 'mercado', name: 'Mercado de Rialto', type: 'eat', lat: 45.43963, lng: 12.33452, day: 1, time: '16:00' },
    { id: 'rialto', wiki: 'Q52505', name: 'Puente de Rialto', type: 'see', lat: 45.43819, lng: 12.33568, day: 1, time: '17:00' },
    { id: 'marcos', wiki: 'Q172988', name: 'Basílica de San Marcos', type: 'see', lat: 45.43454, lng: 12.33982, day: 2, time: '09:30' },
    { id: 'campanile', wiki: 'Q754194', name: 'Campanile', type: 'see', lat: 45.43403, lng: 12.33904, day: 2, time: '11:00' },
    { id: 'ducal', wiki: 'Q189883', name: 'Palacio Ducal', type: 'see', lat: 45.43421, lng: 12.34059, day: 2, time: '12:00' },
    { id: 'libreria', wiki: 'Q105701848', name: 'Librería Acqua Alta', type: 'do', lat: 45.43805, lng: 12.34226, day: 2, time: '16:00' },
    { id: 'murano', name: 'Museo del Vidrio, Murano', type: 'see', lat: 45.45661, lng: 12.35688, day: 3, time: '10:00' },
    { id: 'burano', name: 'Burano', type: 'do', lat: 45.48535, lng: 12.41753, day: 3, time: '13:00', notes: 'La isla de las casas de colores.' },
    { id: 'accademia', wiki: 'Q338330', name: 'Galerías de la Academia', type: 'see', lat: 45.43136, lng: 12.32809, day: null, notes: 'Por si llueve.' },
    { id: 'guggenheim', wiki: 'Q1049033', name: 'Colección Peggy Guggenheim', type: 'see', lat: 45.4308, lng: 12.33154, day: null },
  ],
};
