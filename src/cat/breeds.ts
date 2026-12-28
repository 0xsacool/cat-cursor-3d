import { CatBreed, CatBreedId, CatPalette, CatSettings } from '../types';
import catCalicoPhoto from '../assets/my-cats/mine-calico.jpg';
import catTabbyPhoto from '../assets/my-cats/mine-tabby.jpg';
import catBlackPhoto from '../assets/my-cats/mine-black.jpg';
import catTortiePhoto from '../assets/my-cats/mine-tortie.jpg';

export const CAT_BREEDS: CatBreed[] = [
  {
    id: 'black',
    name: 'Midnight',
    nameTh: 'แมวดำ',
    tagline: 'Sleek charcoal coat & glowing amber eyes',
    palette: {
      body: '#25262e',
      secondary: '#1c1d24',
      accent: '#343642',
      innerEar: '#d98a98',
      nose: '#e28f9d',
      eyeLeft: '#f7ba32',
      eyeRight: '#f7ba32',
      collar: '#e65a5a',
      pattern: 'solid'
    }
  },
  {
    id: 'orange',
    name: 'Marmalade',
    nameTh: 'แมวส้ม',
    tagline: 'Chaotic ginger tabby with emerald eyes',
    palette: {
      body: '#f2994a',
      secondary: '#cf6f23',
      accent: '#ffe3c2',
      innerEar: '#f4a8a8',
      nose: '#e57a7a',
      eyeLeft: '#57b86e',
      eyeRight: '#57b86e',
      collar: '#3f8cff',
      pattern: 'tabby'
    }
  },
  {
    id: 'calico',
    name: 'Mochi',
    nameTh: 'แมวสามสี',
    tagline: 'Creamy white with caramel & espresso patches',
    palette: {
      body: '#f9f5ee',
      secondary: '#eb8c3b',
      accent: '#332d2b',
      innerEar: '#f4a7b3',
      nose: '#ea8d9a',
      eyeLeft: '#d99a36',
      eyeRight: '#d99a36',
      collar: '#f26b8a',
      pattern: 'calico'
    }
  },
  {
    id: 'tuxedo',
    name: 'Oreo',
    nameTh: 'แมวทักซิโด้',
    tagline: 'Dapper black suit with white paws & bib',
    palette: {
      body: '#22242c',
      secondary: '#f6f7fb',
      accent: '#f6f7fb',
      innerEar: '#e49aa8',
      nose: '#eb96a5',
      eyeLeft: '#64cc78',
      eyeRight: '#64cc78',
      collar: '#ef476f',
      pattern: 'tuxedo'
    }
  },
  {
    id: 'siamese',
    name: 'Wichien Maat',
    nameTh: 'แมววิเชียรมาศ',
    tagline: 'Classic Thai Siamese with sapphire eyes',
    palette: {
      body: '#f3e7d3',
      secondary: '#4a372c',
      accent: '#5d4537',
      innerEar: '#8b6a5b',
      nose: '#3b2b23',
      eyeLeft: '#4aa8ff',
      eyeRight: '#4aa8ff',
      collar: '#d9a441',
      pattern: 'siamese'
    }
  },
  {
    id: 'khaomanee',
    name: 'Khao Manee',
    nameTh: 'แมวขาวมณี',
    tagline: 'Snow-white Thai jewel with odd eyes',
    palette: {
      body: '#f8f9fc',
      secondary: '#e8ecf5',
      accent: '#ffffff',
      innerEar: '#f7b2c4',
      nose: '#f29eb3',
      eyeLeft: '#47b0ff',
      eyeRight: '#f4b938',
      collar: '#8f6eff',
      pattern: 'solid'
    }
  },
  {
    id: 'blue',
    name: 'Misty',
    nameTh: 'แมวเทาบริติช',
    tagline: 'Plush slate-blue fur & warm copper eyes',
    palette: {
      body: '#768294',
      secondary: '#5f6a7a',
      accent: '#98a4b5',
      innerEar: '#d89aa8',
      nose: '#59606d',
      eyeLeft: '#f09b38',
      eyeRight: '#f09b38',
      collar: '#4ecdc4',
      pattern: 'solid'
    }
  },
  {
    id: 'sakura',
    name: 'Sakura',
    nameTh: 'แมวซากุระ',
    tagline: 'Pastel blossom pink dream kitty',
    palette: {
      body: '#f9c8d6',
      secondary: '#f29db5',
      accent: '#fff2f6',
      innerEar: '#f282a2',
      nose: '#e66c8e',
      eyeLeft: '#7a6df0',
      eyeRight: '#7a6df0',
      collar: '#ffca57',
      pattern: 'tuxedo'
    }
  },

  // ===== แมวของฉัน (สร้างจากรูปถ่ายจริง) =====
  {
    id: 'mine-calico',
    name: 'My Calico',
    nameTh: 'สามสีหน้าลาย',
    tagline: 'ขาวสะอาด หน้าลายเทา-ส้ม หลังดำส้ม ตาเหลืองทอง ปลอกคอฟ้า',
    group: 'mine',
    photo: catCalicoPhoto,
    palette: {
      body: '#f7f4ef',      // white coat
      secondary: '#d48a4c', // orange patches
      accent: '#3b3634',    // black-brown back saddle
      extra: '#8a837c',     // grey tabby head patch
      innerEar: '#f0a9a9',
      nose: '#f29a9a',
      eyeLeft: '#e2b627',
      eyeRight: '#e2b627',
      collar: '#7cc4c9',    // teal collar
      bell: '#e8c94a',
      pattern: 'calicoWhite'
    }
  },
  {
    id: 'mine-tabby',
    name: 'My Tabby',
    nameTh: 'ลายสลิดน้ำตาล',
    tagline: 'ลายสลิดน้ำตาลเทา หางปลายดำ ตาสีอำพัน',
    group: 'mine',
    photo: catTabbyPhoto,
    palette: {
      body: '#9c8566',      // warm brown-grey agouti
      secondary: '#4e4233', // dark mackerel stripes
      accent: '#cdbb9c',    // light chest
      innerEar: '#e9a3a0',
      nose: '#d9867c',
      eyeLeft: '#b88d3a',
      eyeRight: '#b88d3a',
      collar: '#e65a5a',
      tailTip: '#2c2620',
      pattern: 'tabby'
    }
  },
  {
    id: 'mine-black',
    name: 'My Black Cat',
    nameTh: 'ดำปลอกคอแดง',
    tagline: 'ดำขลับทั้งตัว ปลอกคอแดงกระดิ่งเงิน',
    group: 'mine',
    photo: catBlackPhoto,
    palette: {
      body: '#1d1d22',
      secondary: '#151519',
      accent: '#2a2a31',
      innerEar: '#b98088',
      nose: '#4a3e42',
      eyeLeft: '#d8b13a',
      eyeRight: '#d8b13a',
      collar: '#e0353f',    // red collar
      bell: '#d6d9df',      // silver bell
      pattern: 'solid'
    }
  },
  {
    id: 'mine-tortie',
    name: 'My Tortie',
    nameTh: 'กระดองเต่าถุงเท้าขาว',
    tagline: 'ลายกระดองเต่าดำ-ส้ม คางขาว ถุงเท้าขาว ปลอกคอชมพูกระดิ่งชมพู',
    group: 'mine',
    photo: catTortiePhoto,
    palette: {
      body: '#231c19',      // black base
      secondary: '#c47a3e', // orange mottling
      accent: '#dba46a',    // light caramel flecks
      innerEar: '#c99aa0',
      nose: '#3a2c28',
      eyeLeft: '#d9a52b',
      eyeRight: '#d9a52b',
      collar: '#f0546e',    // pink-red collar
      bell: '#f4a6bf',      // pink bell
      paw: '#f6f4f0',       // white socks
      chin: '#f6f4f0',      // white chin
      pattern: 'tortie'
    }
  }
];

export function getPaletteForSettings(settings: CatSettings): CatPalette {
  if (settings.breed === 'custom') {
    return {
      body: settings.customBody,
      secondary: settings.customAccent,
      accent: settings.customAccent,
      innerEar: '#f2a4b5',
      nose: '#ea8d9f',
      eyeLeft: settings.customEye,
      eyeRight: settings.customEye,
      collar: '#f25c6e',
      pattern: 'tuxedo'
    };
  }
  const found = CAT_BREEDS.find((b) => b.id === settings.breed);
  return (found ?? CAT_BREEDS[0]).palette;
}

export function getBreedById(id: CatBreedId): CatBreed | undefined {
  return CAT_BREEDS.find((b) => b.id === id);
}
