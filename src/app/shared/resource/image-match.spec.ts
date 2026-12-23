import { alike, nameMatcher } from './image-match';

const records = [
  { id: 1, titulo: '20% en toda la carta', apoyo: 'Trattoria Lido' }, { id: 2, titulo: '2x1 en pizzas familiares', apoyo: 'Pizzería Sur' }, { id: 6, titulo: 'S/ 50 en circuito de spa', apoyo: 'Spa Serena' },
  { id: 20, titulo: '10% en frutas y verduras', apoyo: 'Mercado Vivo' }, { id: 21, titulo: 'Envío gratis', apoyo: 'Mercado Vivo' }, { id: 26, titulo: 'Latte de cortesía', apoyo: 'Café Mirador' }, { id: 30, titulo: 'Envío gratis', apoyo: 'Dulce Alba' },
];
const match = nameMatcher({ records, campo: 'imagen', suffixes: { imagenDetalle: 'detalle' }, singular: 'beneficio' });

describe('nameMatcher', () => {
  it.each([
    ['26.jpg', 26, 'imagen', 'id'], ['fotos/26-DETALLE.PNG', 26, 'imagenDetalle', 'id'], ['26 detalle final.png', 26, 'imagenDetalle', 'id'], ['ID 26.webp', 26, 'imagen', 'id'], ['026.jpg', 26, 'imagen', 'id'], ['26 (1).jpg', 26, 'imagen', 'id'],
    ['26 - Latte de cortesía.jpg', 26, 'imagen', 'id'], ['latte de cortesia 26.jpg', 26, 'imagen', 'id'], ['26_cafe_mirador.jpg', 26, 'imagen', 'id'],
    ['Latte_Cortesía_FINAL.jpg', 26, 'imagen', 'nombre'], ['latte de cortesia detalle.jpg', 26, 'imagenDetalle', 'nombre'], ['latte de cortesia 1200x750.jpg', 26, 'imagen', 'nombre'],
    ['20% en toda la carta.jpg', 1, 'imagen', 'nombre'], ['20 en toda la carta.jpg', 1, 'imagen', 'nombre'], ['S 50 en circuito de spa.jpg', 6, 'imagen', 'nombre'], ['2x1 en pizzas familiares.jpg', 2, 'imagen', 'nombre'],
    ['envio gratis dulce alba.jpg', 30, 'imagen', 'nombre'],
  ])('%s se asigna', (nombre, id, campo, por) => { expect(match(nombre)).toMatchObject({ id, campo, por, motivo: '', sugerencias: [] }); });

  it('con dudas no asigna: sugiere', () => {
    expect(match('envio gratis.jpg')).toMatchObject({ id: null, sugerencias: [21, 30], motivo: 'Hay 2 con ese nombre. Elige cuál es.' });
    expect(match('latte.jpg')).toMatchObject({ id: null, sugerencias: [26] }); expect(match('late cortecia.jpg').sugerencias[0]).toBe(26);
    expect(match('cafe mirador.jpg')).toMatchObject({ id: null, sugerencias: [26] }); expect(match('circuito de spa.jpg').id).toBeNull();
    const x = match('26 - Envío gratis.jpg'); expect(x).toMatchObject({ id: null, motivo: 'El ID 26 es «Latte de cortesía», pero el nombre dice otra cosa.' }); expect(x.sugerencias).toEqual([26, 21, 30]);
  });
  it('los números de la cámara, las medidas y los descuentos no son un ID', () => {
    for (const n of ['IMG_26.jpg', 'IMG-20261223-WA0026.jpg', 'foto 26.jpg', 'foto 1200x750.jpg', 'Screenshot 26.png', '26% menos.jpg', 'DSC00026.jpg']) expect(match(n).id).toBeNull();
  });
  it('dice por qué no reconoce', () => { expect(match('9999.jpg').motivo).toBe('No existe el ID 9999.'); expect(match('promo.jpg')).toMatchObject({ motivo: 'El nombre no coincide con ningún beneficio.', sugerencias: [] }); });
  it('alike acepta una letra de diferencia solo en palabras largas', () => { expect(alike('pizza', 'pizzas')).toBe(true); expect(alike('cortesia', 'cortecia')).toBe(true); expect(alike('spa', 'spas')).toBe(false); expect(alike('12345', '12346')).toBe(false); });
});
