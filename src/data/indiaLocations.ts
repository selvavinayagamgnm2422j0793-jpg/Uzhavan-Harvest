export type IndianRegionType = 'STATE' | 'UNION_TERRITORY';

export interface IndiaStateSeed {
  stateId: string;
  stateName: string;
  stateCode: string;
  type: IndianRegionType;
  districts: string[];
}

export interface IndiaStateView {
  stateId: string;
  stateName: string;
  stateCode: string;
  type: IndianRegionType;
  isActive: boolean;
}

export interface IndiaDistrictView {
  districtId: string;
  districtName: string;
  stateId: string;
  districtCode: string;
  isActive: boolean;
}

export interface IndiaTalukView {
  talukId: string;
  talukName: string;
  districtId: string;
  isActive: boolean;
}

export const LOCATION_DB_VERSION = '2026.1';
export const LOCATION_DB_SOURCE = 'https://igod.gov.in/districts';
export const LOCATION_DB_UPDATED = '2026-04-27';

export function slugifyLocationId(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function makeDistrictId(stateId: string, districtName: string): string {
  return `${stateId}__${slugifyLocationId(districtName)}`.slice(0, 110);
}

export function makeDistrictCode(stateCode: string, districtName: string, index: number): string {
  const letters = districtName
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 3)
    .padEnd(3, 'X');
  return `${stateCode}-${letters}-${String(index + 1).padStart(2, '0')}`;
}

export function makeTalukId(districtId: string, talukName: string): string {
  return `${districtId}__${slugifyLocationId(talukName)}`.slice(0, 120);
}

export function isValidPinCode(pin: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pin.trim());
}

/**
 * Authoritative reference: Government of India Integrated Government Online Directory
 * (https://igod.gov.in/districts) and Local Government Directory (https://lgdirectory.gov.in/).
 * Covers all 28 States and all 8 Union Territories with current official districts.
 */
export const INDIA_STATES_AND_DISTRICTS: IndiaStateSeed[] = [
  // ===================== 28 STATES =====================
  {
    stateId: 'andhra-pradesh',
    stateName: 'Andhra Pradesh',
    stateCode: 'AP',
    type: 'STATE',
    districts: [
      'Alluri Sitharama Raju',
      'Anakapalli',
      'Ananthapuramu',
      'Annamayya',
      'Bapatla',
      'Chittoor',
      'Dr. B.R. Ambedkar Konaseema',
      'East Godavari',
      'Eluru',
      'Guntur',
      'Kakinada',
      'Krishna',
      'Kurnool',
      'Markapuram',
      'Nandyal',
      'NTR',
      'Palnadu',
      'Parvathipuram Manyam',
      'Polavaram',
      'Prakasam',
      'Sri Potti Sriramulu Nellore',
      'Sri Sathya Sai',
      'Srikakulam',
      'Tirupati',
      'Visakhapatnam',
      'Vizianagaram',
      'West Godavari',
      'YSR Kadapa',
    ],
  },
  {
    stateId: 'arunachal-pradesh',
    stateName: 'Arunachal Pradesh',
    stateCode: 'AR',
    type: 'STATE',
    districts: [
      'Anjaw',
      'Bichom',
      'Changlang',
      'Dibang Valley',
      'East Kameng',
      'East Siang',
      'Itanagar Capital Complex',
      'Kamle',
      'Keyi Panyor',
      'Kra Daadi',
      'Kurung Kumey',
      'Lepa-Rada',
      'Lohit',
      'Longding',
      'Lower Dibang Valley',
      'Lower Siang',
      'Lower Subansiri',
      'Namsai',
      'Pakke-Kessang',
      'Papum Pare',
      'Shi-Yomi',
      'Siang',
      'Tawang',
      'Tirap',
      'Upper Siang',
      'Upper Subansiri',
      'West Kameng',
      'West Siang',
    ],
  },
  {
    stateId: 'assam',
    stateName: 'Assam',
    stateCode: 'AS',
    type: 'STATE',
    districts: [
      'Bajali',
      'Baksa',
      'Barpeta',
      'Biswanath',
      'Bongaigaon',
      'Cachar',
      'Charaideo',
      'Chirang',
      'Darrang',
      'Dhemaji',
      'Dhubri',
      'Dibrugarh',
      'Dima Hasao',
      'Goalpara',
      'Golaghat',
      'Hailakandi',
      'Hojai',
      'Jorhat',
      'Kamrup',
      'Kamrup Metropolitan',
      'Karbi Anglong',
      'Kokrajhar',
      'Lakhimpur',
      'Majuli',
      'Morigaon',
      'Nagaon',
      'Nalbari',
      'Sivasagar',
      'Sonitpur',
      'South Salmara-Mankachar',
      'Sribhumi',
      'Tamulpur',
      'Tinsukia',
      'Udalguri',
      'West Karbi Anglong',
    ],
  },
  {
    stateId: 'bihar',
    stateName: 'Bihar',
    stateCode: 'BR',
    type: 'STATE',
    districts: [
      'Araria',
      'Arwal',
      'Aurangabad',
      'Banka',
      'Begusarai',
      'Bhagalpur',
      'Bhojpur',
      'Buxar',
      'Darbhanga',
      'East Champaran',
      'Gaya',
      'Gopalganj',
      'Jamui',
      'Jehanabad',
      'Kaimur',
      'Katihar',
      'Khagaria',
      'Kishanganj',
      'Lakhisarai',
      'Madhepura',
      'Madhubani',
      'Munger',
      'Muzaffarpur',
      'Nalanda',
      'Nawada',
      'Patna',
      'Purnia',
      'Rohtas',
      'Saharsa',
      'Samastipur',
      'Saran',
      'Sheikhpura',
      'Sheohar',
      'Sitamarhi',
      'Siwan',
      'Supaul',
      'Vaishali',
      'West Champaran',
    ],
  },
  {
    stateId: 'chhattisgarh',
    stateName: 'Chhattisgarh',
    stateCode: 'CG',
    type: 'STATE',
    districts: [
      'Balod',
      'Balodabazar-Bhatapara',
      'Balrampur-Ramanujganj',
      'Bastar',
      'Bemetara',
      'Bijapur',
      'Bilaspur',
      'Dakshin Bastar Dantewada',
      'Dhamtari',
      'Durg',
      'Gariaband',
      'Gaurella-Pendra-Marwahi',
      'Janjgir-Champa',
      'Jashpur',
      'Kabirdham',
      'Kanker',
      'Khairagarh-Chhuikhadan-Gandai',
      'Kondagaon',
      'Korba',
      'Koriya',
      'Mahasamund',
      'Manendragarh-Chirmiri-Bharatpur',
      'Mohla-Manpur-Ambagarh Chowki',
      'Mungeli',
      'Narayanpur',
      'Raigarh',
      'Raipur',
      'Rajnandgaon',
      'Sakti',
      'Sarangarh-Bilaigarh',
      'Sukma',
      'Surajpur',
      'Surguja',
    ],
  },
  {
    stateId: 'goa',
    stateName: 'Goa',
    stateCode: 'GA',
    type: 'STATE',
    districts: ['North Goa', 'South Goa'],
  },
  {
    stateId: 'gujarat',
    stateName: 'Gujarat',
    stateCode: 'GJ',
    type: 'STATE',
    districts: [
      'Ahmedabad',
      'Amreli',
      'Anand',
      'Aravalli',
      'Banaskantha',
      'Bharuch',
      'Bhavnagar',
      'Botad',
      'Chhota Udaipur',
      'Dahod',
      'Dang',
      'Devbhoomi Dwarka',
      'Gandhinagar',
      'Gir Somnath',
      'Jamnagar',
      'Junagadh',
      'Kachchh',
      'Kheda',
      'Mahisagar',
      'Mehsana',
      'Morbi',
      'Narmada',
      'Navsari',
      'Panchmahal',
      'Patan',
      'Porbandar',
      'Rajkot',
      'Sabarkantha',
      'Surat',
      'Surendranagar',
      'Tapi',
      'Vadodara',
      'Valsad',
      'Vav-Tharad',
    ],
  },
  {
    stateId: 'haryana',
    stateName: 'Haryana',
    stateCode: 'HR',
    type: 'STATE',
    districts: [
      'Ambala',
      'Bhiwani',
      'Charkhi Dadri',
      'Faridabad',
      'Fatehabad',
      'Gurugram',
      'Hisar',
      'Jhajjar',
      'Jind',
      'Kaithal',
      'Karnal',
      'Kurukshetra',
      'Mahendragarh',
      'Nuh',
      'Palwal',
      'Panchkula',
      'Panipat',
      'Rewari',
      'Rohtak',
      'Sirsa',
      'Sonipat',
      'Yamunanagar',
    ],
  },
  {
    stateId: 'himachal-pradesh',
    stateName: 'Himachal Pradesh',
    stateCode: 'HP',
    type: 'STATE',
    districts: [
      'Bilaspur',
      'Chamba',
      'Hamirpur',
      'Kangra',
      'Kinnaur',
      'Kullu',
      'Lahaul and Spiti',
      'Mandi',
      'Shimla',
      'Sirmaur',
      'Solan',
      'Una',
    ],
  },
  {
    stateId: 'jharkhand',
    stateName: 'Jharkhand',
    stateCode: 'JH',
    type: 'STATE',
    districts: [
      'Bokaro',
      'Chatra',
      'Deoghar',
      'Dhanbad',
      'Dumka',
      'East Singhbhum',
      'Garhwa',
      'Giridih',
      'Godda',
      'Gumla',
      'Hazaribagh',
      'Jamtara',
      'Khunti',
      'Koderma',
      'Latehar',
      'Lohardaga',
      'Pakur',
      'Palamu',
      'Ramgarh',
      'Ranchi',
      'Sahibganj',
      'Seraikela Kharsawan',
      'Simdega',
      'West Singhbhum',
    ],
  },
  {
    stateId: 'karnataka',
    stateName: 'Karnataka',
    stateCode: 'KA',
    type: 'STATE',
    districts: [
      'Bagalkot',
      'Ballari',
      'Belagavi',
      'Bengaluru Rural',
      'Bengaluru Urban',
      'Bidar',
      'Chamarajanagar',
      'Chikkaballapur',
      'Chikkamagaluru',
      'Chitradurga',
      'Dakshina Kannada',
      'Davanagere',
      'Dharwad',
      'Gadag',
      'Hassan',
      'Haveri',
      'Kalaburagi',
      'Kodagu',
      'Kolar',
      'Koppal',
      'Mandya',
      'Mysuru',
      'Raichur',
      'Ramanagara',
      'Shivamogga',
      'Tumakuru',
      'Udupi',
      'Uttara Kannada',
      'Vijayanagara',
      'Vijayapura',
      'Yadgir',
    ],
  },
  {
    stateId: 'kerala',
    stateName: 'Kerala',
    stateCode: 'KL',
    type: 'STATE',
    districts: [
      'Alappuzha',
      'Ernakulam',
      'Idukki',
      'Kannur',
      'Kasaragod',
      'Kollam',
      'Kottayam',
      'Kozhikode',
      'Malappuram',
      'Palakkad',
      'Pathanamthitta',
      'Thiruvananthapuram',
      'Thrissur',
      'Wayanad',
    ],
  },
  {
    stateId: 'madhya-pradesh',
    stateName: 'Madhya Pradesh',
    stateCode: 'MP',
    type: 'STATE',
    districts: [
      'Agar Malwa',
      'Alirajpur',
      'Anuppur',
      'Ashoknagar',
      'Balaghat',
      'Barwani',
      'Betul',
      'Bhind',
      'Bhopal',
      'Burhanpur',
      'Chhatarpur',
      'Chhindwara',
      'Damoh',
      'Datia',
      'Dewas',
      'Dhar',
      'Dindori',
      'Guna',
      'Gwalior',
      'Harda',
      'Indore',
      'Jabalpur',
      'Jhabua',
      'Katni',
      'Khandwa',
      'Khargone',
      'Maihar',
      'Mandla',
      'Mandsaur',
      'Mauganj',
      'Morena',
      'Narmadapuram',
      'Narsinghpur',
      'Neemuch',
      'Niwari',
      'Pandhurna',
      'Panna',
      'Raisen',
      'Rajgarh',
      'Ratlam',
      'Rewa',
      'Sagar',
      'Satna',
      'Sehore',
      'Seoni',
      'Shahdol',
      'Shajapur',
      'Sheopur',
      'Shivpuri',
      'Sidhi',
      'Singrauli',
      'Tikamgarh',
      'Ujjain',
      'Umaria',
      'Vidisha',
    ],
  },
  {
    stateId: 'maharashtra',
    stateName: 'Maharashtra',
    stateCode: 'MH',
    type: 'STATE',
    districts: [
      'Ahilyanagar',
      'Akola',
      'Amravati',
      'Beed',
      'Bhandara',
      'Buldhana',
      'Chandrapur',
      'Chhatrapati Sambhajinagar',
      'Dharashiv',
      'Dhule',
      'Gadchiroli',
      'Gondia',
      'Hingoli',
      'Jalgaon',
      'Jalna',
      'Kolhapur',
      'Latur',
      'Mumbai City',
      'Mumbai Suburban',
      'Nagpur',
      'Nanded',
      'Nandurbar',
      'Nashik',
      'Palghar',
      'Parbhani',
      'Pune',
      'Raigad',
      'Ratnagiri',
      'Sangli',
      'Satara',
      'Sindhudurg',
      'Solapur',
      'Thane',
      'Wardha',
      'Washim',
      'Yavatmal',
    ],
  },
  {
    stateId: 'manipur',
    stateName: 'Manipur',
    stateCode: 'MN',
    type: 'STATE',
    districts: [
      'Bishnupur',
      'Chandel',
      'Churachandpur',
      'Imphal East',
      'Imphal West',
      'Jiribam',
      'Kakching',
      'Kamjong',
      'Kangpokpi',
      'Noney',
      'Pherzawl',
      'Senapati',
      'Tamenglong',
      'Tengnoupal',
      'Thoubal',
      'Ukhrul',
    ],
  },
  {
    stateId: 'meghalaya',
    stateName: 'Meghalaya',
    stateCode: 'ML',
    type: 'STATE',
    districts: [
      'East Garo Hills',
      'East Jaintia Hills',
      'East Khasi Hills',
      'Eastern West Khasi Hills',
      'North Garo Hills',
      'Ri-Bhoi',
      'South Garo Hills',
      'South West Garo Hills',
      'South West Khasi Hills',
      'West Garo Hills',
      'West Jaintia Hills',
      'West Khasi Hills',
    ],
  },
  {
    stateId: 'mizoram',
    stateName: 'Mizoram',
    stateCode: 'MZ',
    type: 'STATE',
    districts: [
      'Aizawl',
      'Champhai',
      'Hnahthial',
      'Khawzawl',
      'Kolasib',
      'Lawngtlai',
      'Lunglei',
      'Mamit',
      'Saitual',
      'Serchhip',
      'Siaha',
    ],
  },
  {
    stateId: 'nagaland',
    stateName: 'Nagaland',
    stateCode: 'NL',
    type: 'STATE',
    districts: [
      'Chumoukedima',
      'Dimapur',
      'Kiphire',
      'Kohima',
      'Longleng',
      'Mokokchung',
      'Mon',
      'Niuland',
      'Noklak',
      'Peren',
      'Phek',
      'Shamator',
      'Tseminyu',
      'Tuensang',
      'Wokha',
      'Zunheboto',
    ],
  },
  {
    stateId: 'odisha',
    stateName: 'Odisha',
    stateCode: 'OD',
    type: 'STATE',
    districts: [
      'Angul',
      'Balangir',
      'Balasore',
      'Bargarh',
      'Bhadrak',
      'Boudh',
      'Cuttack',
      'Deogarh',
      'Dhenkanal',
      'Gajapati',
      'Ganjam',
      'Jagatsinghpur',
      'Jajpur',
      'Jharsuguda',
      'Kalahandi',
      'Kandhamal',
      'Kendrapara',
      'Kendujhar',
      'Khordha',
      'Koraput',
      'Malkangiri',
      'Mayurbhanj',
      'Nabarangpur',
      'Nayagarh',
      'Nuapada',
      'Puri',
      'Rayagada',
      'Sambalpur',
      'Subarnapur',
      'Sundargarh',
    ],
  },
  {
    stateId: 'punjab',
    stateName: 'Punjab',
    stateCode: 'PB',
    type: 'STATE',
    districts: [
      'Amritsar',
      'Barnala',
      'Bathinda',
      'Faridkot',
      'Fatehgarh Sahib',
      'Fazilka',
      'Ferozepur',
      'Gurdaspur',
      'Hoshiarpur',
      'Jalandhar',
      'Kapurthala',
      'Ludhiana',
      'Malerkotla',
      'Mansa',
      'Moga',
      'Pathankot',
      'Patiala',
      'Rupnagar',
      'Sahibzada Ajit Singh Nagar',
      'Sangrur',
      'Shaheed Bhagat Singh Nagar',
      'Sri Muktsar Sahib',
      'Tarn Taran',
    ],
  },
  {
    stateId: 'rajasthan',
    stateName: 'Rajasthan',
    stateCode: 'RJ',
    type: 'STATE',
    districts: [
      'Ajmer',
      'Alwar',
      'Balotra',
      'Banswara',
      'Baran',
      'Barmer',
      'Beawar',
      'Bharatpur',
      'Bhilwara',
      'Bikaner',
      'Bundi',
      'Chittorgarh',
      'Churu',
      'Dausa',
      'Deeg',
      'Dholpur',
      'Didwana-Kuchaman',
      'Dungarpur',
      'Hanumangarh',
      'Jaipur',
      'Jaisalmer',
      'Jalore',
      'Jhalawar',
      'Jhunjhunu',
      'Jodhpur',
      'Karauli',
      'Khairthal-Tijara',
      'Kota',
      'Kotputli-Behror',
      'Nagaur',
      'Pali',
      'Phalodi',
      'Pratapgarh',
      'Rajsamand',
      'Salumbar',
      'Sawai Madhopur',
      'Sikar',
      'Sirohi',
      'Sri Ganganagar',
      'Tonk',
      'Udaipur',
    ],
  },
  {
    stateId: 'sikkim',
    stateName: 'Sikkim',
    stateCode: 'SK',
    type: 'STATE',
    districts: ['Gangtok', 'Gyalshing', 'Mangan', 'Namchi', 'Pakyong', 'Soreng'],
  },
  {
    stateId: 'tamil-nadu',
    stateName: 'Tamil Nadu',
    stateCode: 'TN',
    type: 'STATE',
    districts: [
      'Ariyalur',
      'Chengalpattu',
      'Chennai',
      'Coimbatore',
      'Cuddalore',
      'Dharmapuri',
      'Dindigul',
      'Erode',
      'Kallakurichi',
      'Kancheepuram',
      'Kanniyakumari',
      'Karur',
      'Krishnagiri',
      'Madurai',
      'Mayiladuthurai',
      'Nagapattinam',
      'Namakkal',
      'Nilgiris',
      'Perambalur',
      'Pudukkottai',
      'Ramanathapuram',
      'Ranipet',
      'Salem',
      'Sivaganga',
      'Tenkasi',
      'Thanjavur',
      'Theni',
      'Thoothukudi',
      'Tiruchirappalli',
      'Tirunelveli',
      'Tirupathur',
      'Tiruppur',
      'Tiruvallur',
      'Tiruvannamalai',
      'Tiruvarur',
      'Vellore',
      'Viluppuram',
      'Virudhunagar',
    ],
  },
  {
    stateId: 'telangana',
    stateName: 'Telangana',
    stateCode: 'TS',
    type: 'STATE',
    districts: [
      'Adilabad',
      'Bhadradri Kothagudem',
      'Hanumakonda',
      'Hyderabad',
      'Jagtial',
      'Jangaon',
      'Jayashankar Bhupalpally',
      'Jogulamba Gadwal',
      'Kamareddy',
      'Karimnagar',
      'Khammam',
      'Kumuram Bheem Asifabad',
      'Mahabubabad',
      'Mahabubnagar',
      'Mancherial',
      'Medak',
      'Medchal-Malkajgiri',
      'Mulugu',
      'Nagarkurnool',
      'Nalgonda',
      'Narayanpet',
      'Nirmal',
      'Nizamabad',
      'Peddapalli',
      'Rajanna Sircilla',
      'Rangareddy',
      'Sangareddy',
      'Siddipet',
      'Suryapet',
      'Vikarabad',
      'Wanaparthy',
      'Warangal',
      'Yadadri Bhuvanagiri',
    ],
  },
  {
    stateId: 'tripura',
    stateName: 'Tripura',
    stateCode: 'TR',
    type: 'STATE',
    districts: [
      'Dhalai',
      'Gomati',
      'Khowai',
      'North Tripura',
      'Sepahijala',
      'South Tripura',
      'Unakoti',
      'West Tripura',
    ],
  },
  {
    stateId: 'uttar-pradesh',
    stateName: 'Uttar Pradesh',
    stateCode: 'UP',
    type: 'STATE',
    districts: [
      'Agra',
      'Aligarh',
      'Ambedkar Nagar',
      'Amethi',
      'Amroha',
      'Auraiya',
      'Ayodhya',
      'Azamgarh',
      'Baghpat',
      'Bahraich',
      'Ballia',
      'Balrampur',
      'Banda',
      'Barabanki',
      'Bareilly',
      'Basti',
      'Bhadohi',
      'Bijnor',
      'Budaun',
      'Bulandshahr',
      'Chandauli',
      'Chitrakoot',
      'Deoria',
      'Etah',
      'Etawah',
      'Farrukhabad',
      'Fatehpur',
      'Firozabad',
      'Gautam Buddha Nagar',
      'Ghaziabad',
      'Ghazipur',
      'Gonda',
      'Gorakhpur',
      'Hamirpur',
      'Hapur',
      'Hardoi',
      'Hathras',
      'Jalaun',
      'Jaunpur',
      'Jhansi',
      'Kannauj',
      'Kanpur Dehat',
      'Kanpur Nagar',
      'Kasganj',
      'Kaushambi',
      'Kushinagar',
      'Lakhimpur Kheri',
      'Lalitpur',
      'Lucknow',
      'Maharajganj',
      'Mahoba',
      'Mainpuri',
      'Mathura',
      'Mau',
      'Meerut',
      'Mirzapur',
      'Moradabad',
      'Muzaffarnagar',
      'Pilibhit',
      'Pratapgarh',
      'Prayagraj',
      'Raebareli',
      'Rampur',
      'Saharanpur',
      'Sambhal',
      'Sant Kabir Nagar',
      'Shahjahanpur',
      'Shamli',
      'Shravasti',
      'Siddharthnagar',
      'Sitapur',
      'Sonbhadra',
      'Sultanpur',
      'Unnao',
      'Varanasi',
    ],
  },
  {
    stateId: 'uttarakhand',
    stateName: 'Uttarakhand',
    stateCode: 'UK',
    type: 'STATE',
    districts: [
      'Almora',
      'Bageshwar',
      'Chamoli',
      'Champawat',
      'Dehradun',
      'Haridwar',
      'Nainital',
      'Pauri Garhwal',
      'Pithoragarh',
      'Rudraprayag',
      'Tehri Garhwal',
      'Udham Singh Nagar',
      'Uttarkashi',
    ],
  },
  {
    stateId: 'west-bengal',
    stateName: 'West Bengal',
    stateCode: 'WB',
    type: 'STATE',
    districts: [
      'Alipurduar',
      'Bankura',
      'Birbhum',
      'Cooch Behar',
      'Dakshin Dinajpur',
      'Darjeeling',
      'Hooghly',
      'Howrah',
      'Jalpaiguri',
      'Jhargram',
      'Kalimpong',
      'Kolkata',
      'Malda',
      'Murshidabad',
      'Nadia',
      'North 24 Parganas',
      'Paschim Bardhaman',
      'Paschim Medinipur',
      'Purba Bardhaman',
      'Purba Medinipur',
      'Purulia',
      'South 24 Parganas',
      'Uttar Dinajpur',
    ],
  },

  // ===================== 8 UNION TERRITORIES =====================
  {
    stateId: 'andaman-and-nicobar-islands',
    stateName: 'Andaman and Nicobar Islands',
    stateCode: 'AN',
    type: 'UNION_TERRITORY',
    districts: ['Nicobar', 'North and Middle Andaman', 'South Andaman'],
  },
  {
    stateId: 'chandigarh',
    stateName: 'Chandigarh',
    stateCode: 'CH',
    type: 'UNION_TERRITORY',
    districts: ['Chandigarh'],
  },
  {
    stateId: 'dadra-and-nagar-haveli-and-daman-and-diu',
    stateName: 'Dadra and Nagar Haveli and Daman and Diu',
    stateCode: 'DH',
    type: 'UNION_TERRITORY',
    districts: ['Dadra and Nagar Haveli', 'Daman', 'Diu'],
  },
  {
    stateId: 'delhi',
    stateName: 'Delhi',
    stateCode: 'DL',
    type: 'UNION_TERRITORY',
    districts: [
      'Central Delhi',
      'East Delhi',
      'New Delhi',
      'North Delhi',
      'North East Delhi',
      'North West Delhi',
      'Shahdara',
      'South Delhi',
      'South East Delhi',
      'South West Delhi',
      'West Delhi',
    ],
  },
  {
    stateId: 'jammu-and-kashmir',
    stateName: 'Jammu and Kashmir',
    stateCode: 'JK',
    type: 'UNION_TERRITORY',
    districts: [
      'Anantnag',
      'Bandipora',
      'Baramulla',
      'Budgam',
      'Doda',
      'Ganderbal',
      'Jammu',
      'Kathua',
      'Kishtwar',
      'Kulgam',
      'Kupwara',
      'Poonch',
      'Pulwama',
      'Rajouri',
      'Ramban',
      'Reasi',
      'Samba',
      'Shopian',
      'Srinagar',
      'Udhampur',
    ],
  },
  {
    stateId: 'ladakh',
    stateName: 'Ladakh',
    stateCode: 'LA',
    type: 'UNION_TERRITORY',
    districts: ['Changthang', 'Drass', 'Kargil', 'Leh', 'Nubra', 'Sankoo', 'Sham', 'Zanskar'],
  },
  {
    stateId: 'lakshadweep',
    stateName: 'Lakshadweep',
    stateCode: 'LD',
    type: 'UNION_TERRITORY',
    districts: ['Lakshadweep'],
  },
  {
    stateId: 'puducherry',
    stateName: 'Puducherry',
    stateCode: 'PY',
    type: 'UNION_TERRITORY',
    districts: ['Karaikal', 'Mahe', 'Puducherry', 'Yanam'],
  },
];

/**
 * Official Taluk / Tehsil / Mandal directory mapped by `districtId`
 * Covers every district in Tamil Nadu plus major agricultural hubs across India.
 * Farmers in any district can also enter an unlisted taluk/tehsil/mandal manually.
 */
export const INDIA_TALUKS_BY_DISTRICT: Record<string, string[]> = {
  // Tamil Nadu (all 38 districts)
  'tamil-nadu__ariyalur': ['Andimadam', 'Ariyalur', 'Sendurai', 'Udayarpalayam'],
  'tamil-nadu__chengalpattu': ['Chengalpattu', 'Cheyyur', 'Madurantakam', 'Pallavaram', 'Tambaram', 'Thirukalukundram', 'Thiruporur', 'Vandalur'],
  'tamil-nadu__chennai': ['Alandur', 'Ambattur', 'Aminjikarai', 'Ayanavaram', 'Egmore', 'Guindy', 'Madhavaram', 'Maduravoyal', 'Mambalam', 'Mylapore', 'Perambur', 'Purasawalkam', 'Sholinganallur', 'Thiruvottiyur', 'Tondiarpet', 'Velachery'],
  'tamil-nadu__coimbatore': ['Anaimalai', 'Annur', 'Coimbatore North', 'Coimbatore South', 'Kinathukadavu', 'Madukkarai', 'Mettupalayam', 'Perur', 'Pollachi', 'Sulur', 'Valparai'],
  'tamil-nadu__cuddalore': ['Bhuvanagiri', 'Chidambaram', 'Cuddalore', 'Kattumannarkoil', 'Kurinjipadi', 'Panruti', 'Srimushnam', 'Tittakudi', 'Veppur', 'Vriddhachalam'],
  'tamil-nadu__dharmapuri': ['Dharmapuri', 'Harur', 'Karimangalam', 'Nallampalli', 'Palacode', 'Pappireddipatti', 'Pennagaram'],
  'tamil-nadu__dindigul': ['Athoor', 'Dindigul East', 'Dindigul West', 'Gujiliamparai', 'Kodaikanal', 'Natham', 'Nilakottai', 'Oddanchatram', 'Palani', 'Vedasandur'],
  'tamil-nadu__erode': ['Anthiyur', 'Bhavani', 'Erode', 'Gobichettipalayam', 'Kodumudi', 'Modakkurichi', 'Nambiyur', 'Perundurai', 'Sathyamangalam', 'Thalavadi'],
  'tamil-nadu__kallakurichi': ['Chinnasalem', 'Kallakurichi', 'Kalvarayan Hills', 'Sankarapuram', 'Tirukoilur', 'Ulundurpet'],
  'tamil-nadu__kancheepuram': ['Kancheepuram', 'Kundrathur', 'Sriperumbudur', 'Uthiramerur', 'Walajabad'],
  'tamil-nadu__kanniyakumari': ['Agastheeswaram', 'Kalkulam', 'Killiyoor', 'Thiruvattar', 'Thovalai', 'Vilavancode'],
  'tamil-nadu__karur': ['Aravakurichi', 'Kadavur', 'Karur', 'Krishnarayapuram', 'Kulithalai', 'Manmangalam', 'Pugalur'],
  'tamil-nadu__krishnagiri': ['Anchetty', 'Bargur', 'Denkanikottai', 'Hosur', 'Krishnagiri', 'Pochampalli', 'Shoolagiri', 'Uthangarai'],
  'tamil-nadu__madurai': ['Kalligudi', 'Madurai East', 'Madurai North', 'Madurai South', 'Madurai West', 'Melur', 'Peraiyur', 'Thirumangalam', 'Thiruparankundram', 'Usilampatti', 'Vadipatti'],
  'tamil-nadu__mayiladuthurai': ['Kuthalam', 'Mayiladuthurai', 'Sirkali', 'Tharangambadi'],
  'tamil-nadu__nagapattinam': ['Kilvelur', 'Nagapattinam', 'Thirukkuvalai', 'Vedaranyam'],
  'tamil-nadu__namakkal': ['Kollimalai', 'Kumarapalayam', 'Mohanur', 'Namakkal', 'Paramathi Velur', 'Rasipuram', 'Senthamangalam', 'Tiruchengode'],
  'tamil-nadu__nilgiris': ['Coonoor', 'Gudalur', 'Kotagiri', 'Kundah', 'Pandalur', 'Udhagamandalam'],
  'tamil-nadu__perambalur': ['Alathur', 'Kunnam', 'Perambalur', 'Veppanthattai'],
  'tamil-nadu__pudukkottai': ['Alangudi', 'Aranthangi', 'Avudaiyarkoil', 'Gandarvakottai', 'Iluppur', 'Karambakudi', 'Kulathur', 'Manamelkudi', 'Ponnamaravathi', 'Pudukkottai', 'Thirumayam', 'Viralimalai'],
  'tamil-nadu__ramanathapuram': ['Kadaladi', 'Kamuthi', 'Kilakarai', 'Mudukulathur', 'Paramakudi', 'Rajasingamangalam', 'Ramanathapuram', 'Rameswaram', 'Tiruvadanai'],
  'tamil-nadu__ranipet': ['Arakkonam', 'Arcot', 'Kalavai', 'Nemili', 'Sholinghur', 'Walajah'],
  'tamil-nadu__salem': ['Attur', 'Edappadi', 'Gangavalli', 'Kadayampatti', 'Mettur', 'Omalur', 'Pethanaickenpalayam', 'Salem', 'Salem South', 'Salem West', 'Sankari', 'Thalaivasal', 'Valapady', 'Yercaud'],
  'tamil-nadu__sivaganga': ['Devakottai', 'Ilayangudi', 'Kalaiyarkoil', 'Karaikudi', 'Manamadurai', 'Singampunari', 'Sivaganga', 'Thirupathur', 'Thiruppuvanam'],
  'tamil-nadu__tenkasi': ['Alangulam', 'Kadayanallur', 'Sankarankovil', 'Shenkottai', 'Sivagiri', 'Tenkasi', 'Thiruvengadam', 'V.K. Pudur'],
  'tamil-nadu__thanjavur': ['Budalur', 'Kumbakonam', 'Orathanadu', 'Papanasam', 'Pattukkottai', 'Peravurani', 'Thanjavur', 'Thiruvaiyaru', 'Thiruvidaimarudur'],
  'tamil-nadu__theni': ['Andipatti', 'Bodinayakanur', 'Periyakulam', 'Theni', 'Uthamapalayam'],
  'tamil-nadu__thoothukudi': ['Eral', 'Ettayapuram', 'Kayathar', 'Kovilpatti', 'Ottapidaram', 'Sathankulam', 'Srivaikuntam', 'Thoothukudi', 'Tiruchendur', 'Vilathikulam'],
  'tamil-nadu__tiruchirappalli': ['Lalgudi', 'Manachanallur', 'Manapparai', 'Marungapuri', 'Musiri', 'Srirangam', 'Thiruverumbur', 'Thottiyam', 'Thuraiyur', 'Tiruchirappalli East', 'Tiruchirappalli West'],
  'tamil-nadu__tirunelveli': ['Ambasamudram', 'Cheranmahadevi', 'Manur', 'Nanguneri', 'Palayamkottai', 'Radhapuram', 'Tirunelveli', 'Tisayanvilai'],
  'tamil-nadu__tirupathur': ['Ambur', 'Natrampalli', 'Tirupathur', 'Vaniyambadi'],
  'tamil-nadu__tiruppur': ['Avinashi', 'Dharapuram', 'Kangeyam', 'Madathukulam', 'Palladam', 'Tiruppur North', 'Tiruppur South', 'Udumalaipettai', 'Uthukuli'],
  'tamil-nadu__tiruvallur': ['Avadi', 'Gummidipoondi', 'Pallipattu', 'Ponneri', 'Poonamallee', 'R.K. Pet', 'Tiruttani', 'Tiruvallur', 'Uthukkottai'],
  'tamil-nadu__tiruvannamalai': ['Arni', 'Chengam', 'Chetpet', 'Cheyyar', 'Jamunamarathur', 'Kalasapakkam', 'Kilpennathur', 'Polur', 'Thandrampet', 'Tiruvannamalai', 'Vandavasi', 'Vembakkam'],
  'tamil-nadu__tiruvarur': ['Kodavasal', 'Koothanallur', 'Mannargudi', 'Nannilam', 'Needamangalam', 'Thiruthuraipoondi', 'Tiruvarur', 'Valangaiman'],
  'tamil-nadu__vellore': ['Anaicut', 'Gudiyatham', 'Katpadi', 'K.V. Kuppam', 'Pernambut', 'Vellore'],
  'tamil-nadu__viluppuram': ['Gingee', 'Kandachipuram', 'Marakkanam', 'Melmalayanur', 'Tindivanam', 'Vanur', 'Vikravandi', 'Viluppuram'],
  'tamil-nadu__virudhunagar': ['Aruppukkottai', 'Kariapatti', 'Rajapalayam', 'Sattur', 'Sivakasi', 'Srivilliputhur', 'Tiruchuli', 'Vembakottai', 'Virudhunagar', 'Watrap'],

  // Kerala (all 14 districts)
  'kerala__alappuzha': ['Ambalappuzha', 'Chengannur', 'Cherthala', 'Karthikappally', 'Kuttanad', 'Mavelikkara'],
  'kerala__ernakulam': ['Aluva', 'Kanayannur', 'Kochi', 'Kothamangalam', 'Kunnathunad', 'Muvattupuzha', 'Paravur'],
  'kerala__idukki': ['Devikulam', 'Idukki', 'Peerumade', 'Thodupuzha', 'Udumbanchola'],
  'kerala__kannur': ['Iritty', 'Kannur', 'Payyannur', 'Taliparamba', 'Thalassery'],
  'kerala__kasaragod': ['Hosdurg', 'Kasaragod', 'Manjeshwaram', 'Vellarikundu'],
  'kerala__kollam': ['Karunagappally', 'Kollam', 'Kottarakkara', 'Kunnathur', 'Pathanapuram', 'Punalur'],
  'kerala__kottayam': ['Changanassery', 'Kanjirappally', 'Kottayam', 'Meenachil', 'Vaikom'],
  'kerala__kozhikode': ['Koyilandy', 'Kozhikode', 'Thamarassery', 'Vadakara'],
  'kerala__malappuram': ['Ernad', 'Kondotty', 'Nilambur', 'Perinthalmanna', 'Ponnani', 'Tirur', 'Tirurangadi'],
  'kerala__palakkad': ['Alathur', 'Attappady', 'Chittur', 'Mannarkkad', 'Ottappalam', 'Palakkad', 'Pattambi'],
  'kerala__pathanamthitta': ['Adoor', 'Konni', 'Kozhencherry', 'Mallappally', 'Ranni', 'Thiruvalla'],
  'kerala__thiruvananthapuram': ['Chirayinkeezhu', 'Kattakada', 'Nedumangad', 'Neyyattinkara', 'Thiruvananthapuram', 'Varkala'],
  'kerala__thrissur': ['Chalakudy', 'Chavakkad', 'Kodungallur', 'Kunnamkulam', 'Mukundapuram', 'Thalapilly', 'Thrissur'],
  'kerala__wayanad': ['Mananthavady', 'Sulthan Bathery', 'Vythiri'],

  // Karnataka (key agricultural districts)
  'karnataka__bengaluru-rural': ['Devanahalli', 'Doddaballapura', 'Hosakote', 'Nelamangala'],
  'karnataka__bengaluru-urban': ['Anekal', 'Bengaluru East', 'Bengaluru North', 'Bengaluru South', 'Yelahanka'],
  'karnataka__mandya': ['K.R. Pet', 'Maddur', 'Malavalli', 'Mandya', 'Nagamangala', 'Pandavapura', 'Srirangapatna'],
  'karnataka__mysuru': ['H.D. Kote', 'Hunsur', 'K.R. Nagar', 'Mysuru', 'Nanjangud', 'Periyapatna', 'T. Narasipura'],
  'karnataka__kodagu': ['Madikeri', 'Somwarpet', 'Virajpet'],
  'karnataka__hassan': ['Alur', 'Arkalgud', 'Arsikere', 'Belur', 'Channarayapatna', 'Hassan', 'Holenarasipura', 'Sakleshpur'],
  'karnataka__chikkamagaluru': ['Chikkamagaluru', 'Kadur', 'Koppa', 'Mudigere', 'Narasimharajapura', 'Sringeri', 'Tarikere'],
  'karnataka__belagavi': ['Athani', 'Bailhongal', 'Belagavi', 'Chikkodi', 'Gokak', 'Hukkeri', 'Khanapur', 'Raibag', 'Ramdurg', 'Savadatti'],
  'karnataka__dharwad': ['Alnavar', 'Dharwad', 'Hubballi', 'Kalghatgi', 'Kundgol', 'Navalgund'],
  'karnataka__shivamogga': ['Bhadravathi', 'Hosanagara', 'Sagara', 'Shikaripura', 'Shivamogga', 'Soraba', 'Thirthahalli'],

  // Andhra Pradesh & Telangana (key districts)
  'andhra-pradesh__chittoor': ['Chittoor', 'Kuppam', 'Nagari', 'Palamaner', 'Punganur'],
  'andhra-pradesh__guntur': ['Guntur', 'Mangalagiri', 'Ponnur', 'Tadikonda', 'Tenali'],
  'andhra-pradesh__east-godavari': ['Anaparthi', 'Kovvur', 'Nidadavole', 'Rajamahendravaram'],
  'andhra-pradesh__west-godavari': ['Bhimavaram', 'Narasapuram', 'Palakollu', 'Tadepalligudem', 'Tanuku'],
  'andhra-pradesh__markapuram': ['Cumbum', 'Giddalur', 'Kanigiri', 'Markapuram', 'Yerragondapalem'],
  'andhra-pradesh__polavaram': ['Chintoor', 'Maredumilli', 'Polavaram', 'Rampachodavaram'],
  'andhra-pradesh__annamayya': ['Madanapalle', 'Mulakalacheruvu', 'Pileru', 'Rayachoti', 'Tamballapalle'],
  'telangana__nalgonda': ['Devarakonda', 'Miryalaguda', 'Munugode', 'Nakrekal', 'Nalgonda'],
  'telangana__warangal': ['Narsampet', 'Wardhannapet', 'Warangal'],
  'telangana__nizamabad': ['Armoor', 'Balkonda', 'Bodhan', 'Nizamabad'],

  // Maharashtra, Gujarat, Punjab (major farm hubs)
  'maharashtra__nashik': ['Baglan', 'Dindori', 'Igatpuri', 'Malegaon', 'Nashik', 'Niphad', 'Sinnar'],
  'maharashtra__pune': ['Baramati', 'Daund', 'Haveli', 'Indapur', 'Junnar', 'Khed', 'Maval', 'Pune City', 'Shirur'],
  'maharashtra__nagpur': ['Hingna', 'Kamptee', 'Katol', 'Nagpur Rural', 'Nagpur Urban', 'Ramtek', 'Savner'],
  'maharashtra__sangli': ['Jath', 'Kadegaon', 'Kavathe Mahankal', 'Miraj', 'Palus', 'Tasgaon', 'Walwa'],
  'gujarat__vav-tharad': ['Bhabhar', 'Dharnidhar', 'Diyodar', 'Lakhni', 'Rah', 'Suigam', 'Tharad', 'Vav'],
  'gujarat__anand': ['Anand', 'Anklav', 'Borsad', 'Khambhat', 'Petlad', 'Sojitra', 'Tarapur', 'Umreth'],
  'gujarat__rajkot': ['Dhoraji', 'Gondal', 'Jasdan', 'Jetpur', 'Kotda Sangani', 'Lodhika', 'Rajkot', 'Upleta'],
  'punjab__ludhiana': ['Jagraon', 'Khanna', 'Ludhiana East', 'Ludhiana West', 'Payal', 'Raikot', 'Samrala'],
  'punjab__amritsar': ['Ajnala', 'Amritsar I', 'Amritsar II', 'Baba Bakala', 'Majitha'],
};

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function formatPublicLocation(loc: {
  village?: string;
  taluk?: string;
  district?: string;
  state?: string;
}): string {
  return [loc.village, loc.taluk, loc.district, loc.state]
    .map((s) => (s || '').trim())
    .filter(Boolean)
    .join(', ');
}

export function getSeedStates(): IndiaStateView[] {
  return INDIA_STATES_AND_DISTRICTS.map((s) => ({
    stateId: s.stateId,
    stateName: s.stateName,
    stateCode: s.stateCode,
    type: s.type,
    isActive: true,
  }));
}

export function getSeedDistricts(): IndiaDistrictView[] {
  const list: IndiaDistrictView[] = [];
  for (const s of INDIA_STATES_AND_DISTRICTS) {
    s.districts.forEach((name, idx) => {
      list.push({
        districtId: makeDistrictId(s.stateId, name),
        districtName: name,
        stateId: s.stateId,
        districtCode: makeDistrictCode(s.stateCode, name, idx),
        isActive: true,
      });
    });
  }
  return list;
}

export function getSeedTaluks(): IndiaTalukView[] {
  const list: IndiaTalukView[] = [];
  for (const [districtId, names] of Object.entries(INDIA_TALUKS_BY_DISTRICT)) {
    for (const talukName of names) {
      list.push({
        talukId: makeTalukId(districtId, talukName),
        talukName,
        districtId,
        isActive: true,
      });
    }
  }
  return list;
}

export interface MergedIndiaLocations {
  states: IndiaStateView[];
  districts: IndiaDistrictView[];
  taluks: IndiaTalukView[];
  statesById: Map<string, IndiaStateView>;
  districtsByState: Map<string, IndiaDistrictView[]>;
  taluksByDistrict: Map<string, IndiaTalukView[]>;
}

export function mergeIndiaLocations(
  stateOverrides: IndiaStateView[],
  districtOverrides: IndiaDistrictView[],
  talukOverrides: IndiaTalukView[]
): MergedIndiaLocations {
  const stateMap = new Map<string, IndiaStateView>();
  for (const s of getSeedStates()) stateMap.set(s.stateId, s);
  for (const s of stateOverrides) stateMap.set(s.stateId, s);

  const districtMap = new Map<string, IndiaDistrictView>();
  for (const d of getSeedDistricts()) districtMap.set(d.districtId, d);
  for (const d of districtOverrides) districtMap.set(d.districtId, d);

  const talukMap = new Map<string, IndiaTalukView>();
  for (const t of getSeedTaluks()) talukMap.set(t.talukId, t);
  for (const t of talukOverrides) talukMap.set(t.talukId, t);

  const states = Array.from(stateMap.values()).sort((a, b) =>
    a.stateName.localeCompare(b.stateName)
  );
  const districts = Array.from(districtMap.values()).sort((a, b) =>
    a.districtName.localeCompare(b.districtName)
  );
  const taluks = Array.from(talukMap.values()).sort((a, b) =>
    a.talukName.localeCompare(b.talukName)
  );

  const statesById = new Map<string, IndiaStateView>();
  for (const s of states) statesById.set(s.stateId, s);

  const districtsByState = new Map<string, IndiaDistrictView[]>();
  for (const d of districts) {
    const arr = districtsByState.get(d.stateId) || [];
    arr.push(d);
    districtsByState.set(d.stateId, arr);
  }

  const taluksByDistrict = new Map<string, IndiaTalukView[]>();
  for (const t of taluks) {
    const arr = taluksByDistrict.get(t.districtId) || [];
    arr.push(t);
    taluksByDistrict.set(t.districtId, arr);
  }

  return { states, districts, taluks, statesById, districtsByState, taluksByDistrict };
}
