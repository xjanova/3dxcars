// The rule that gives a new car the shape of its model out of our library. Runs in a moment.
import assert from 'node:assert/strict';
import { inLibrary } from '../src/admin/library.js';
const L = [['MG', 'HS', '2020'], ['Honda', 'City', '2020-2024'], ['Honda', 'CR-V', '2017-2022'], ['Honda', 'CR-V', '2023-'], ['Toyota', 'Yaris', ''], ['Toyota', 'Hilux Revo', '2015-'], ['Mazda', '2', '2015-2023'], ['Isuzu', 'D-Max', '2020-']].map(([brand, model, years], id) => ({ id, brand, model, years }));
const is = (brand, model, year, id) => assert.equal(inLibrary({ brand, model, year }, L)?.id ?? null, id, `${brand} ${model} ${year}`);
is('MG', 'HS', 2020, 0); is('mg', 'hs', 2023, 0); is('MG', 'HS 1.5 Turbo X', 2021, 0); is('MG', 'HS PHEV', 2021, 0); is('MG', 'HS', null, 0); is('MG', 'HS', 2030, null); is('MG', 'ZS', 2020, null); is('Toyota', 'HS', 2020, null);
is('Honda', 'City e:HEV RS', 2022, 1); is('Honda', 'City Hatchback', 2022, null); is('Honda', 'City', 2015, null); is('Honda', 'CRV 2.4 EL 4WD', 2019, 2); is('Honda', 'CRV 2.4', 2019, 2); is('Honda', 'CR-V', 2024, 3);
is('Toyota', 'Yaris', 2020, 4); is('Toyota', 'Yaris Ativ', 2020, null); is('Toyota', 'Yaris Cross', 2023, null); is('Toyota', 'Hilux Revo 2.4', 2018, 5); is('Mazda', '2 1.3 S', 2019, 6); is('Mazda', '2 Sports', 2019, null); is('Isuzu', 'D-Max 1.9', 2021, 7); is('Isuzu', '', 2021, null);
console.log('ok   library');
