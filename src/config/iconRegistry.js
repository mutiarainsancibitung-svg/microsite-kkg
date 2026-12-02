import {
  Activity, Archive, Award, BarChart2, BarChart3, Bell, Book, BookMarked,
  BookOpen, BookOpenCheck, Brain, Briefcase, Building2, Calculator, Calendar,
  CheckCircle2, CheckSquare, ClipboardList, Clock, Cloud, Code2, Compass,
  Cpu, Database, Download, FileCode2, FileSpreadsheet, FileText, Film,
  Flame, FlaskConical, Folder, FolderKanban, FolderOpen, Globe, GraduationCap,
  Headphones, Heart, Home, Image, KeyRound, Landmark, Languages, Layers,
  Leaf, Lightbulb, Link2, Lock, Mail, Map, MessageSquare, Microscope,
  Monitor, Music, Newspaper, NotebookPen, Palette, Paperclip, PenTool,
  PlayCircle, Presentation, Puzzle, Radio, Rocket, Scale, School, Search,
  Settings, Shield, ShieldCheck, Sparkles, Star, Target, Terminal, Trophy,
  Upload, Users, Video, Wrench, Zap
} from 'lucide-react';

export const ICON_COMPONENTS = {
  Activity, Archive, Award, BarChart2, BarChart3, Bell, Book, BookMarked,
  BookOpen, BookOpenCheck, Brain, Briefcase, Building2, Calculator, Calendar,
  CheckCircle2, CheckSquare, ClipboardList, Clock, Cloud, Code2, Compass,
  Cpu, Database, Download, FileCode2, FileSpreadsheet, FileText, Film,
  Flame, FlaskConical, Folder, FolderKanban, FolderOpen, Globe, GraduationCap,
  Headphones, Heart, Home, Image, KeyRound, Landmark, Languages, Layers,
  Leaf, Lightbulb, Link2, Lock, Mail, Map, MessageSquare, Microscope,
  Monitor, Music, Newspaper, NotebookPen, Palette, Paperclip, PenTool,
  PlayCircle, Presentation, Puzzle, Radio, Rocket, Scale, School, Search,
  Settings, Shield, ShieldCheck, Sparkles, Star, Target, Terminal, Trophy,
  Upload, Users, Video, Wrench, Zap
};

export const ICON_GROUPS = {
  'Sekolah & Organisasi': [
    { id: 'lucide:GraduationCap', label: 'Wisuda / Kelas' },
    { id: 'lucide:School', label: 'Gedung Sekolah' },
    { id: 'lucide:Building2', label: 'Kampus / Corporate' },
    { id: 'lucide:Users', label: 'Siswa & Guru' },
    { id: 'lucide:Briefcase', label: 'Program Keahlian' },
    { id: 'lucide:Award', label: 'Prestasi' },
    { id: 'lucide:Trophy', label: 'Kompetisi' },
    { id: 'lucide:Target', label: 'Fokus Belajar' },
    { id: 'lucide:Rocket', label: 'Akselerasi' },
    { id: 'lucide:Compass', label: 'Orientasi' },
    { id: 'lucide:Layers', label: 'Tingkat / Program' },
    { id: 'lucide:ShieldCheck', label: 'Terverifikasi' }
  ],
  'Buku & Akademik': [
    { id: 'lucide:BookOpen', label: 'Buku Terbuka' },
    { id: 'lucide:BookOpenCheck', label: 'Modul Selesai' },
    { id: 'lucide:BookMarked', label: 'Silabus' },
    { id: 'lucide:Book', label: 'Referensi' },
    { id: 'lucide:NotebookPen', label: 'Catatan & Tugas' },
    { id: 'lucide:ClipboardList', label: 'Daftar Materi' },
    { id: 'lucide:FileText', label: 'Dokumen PDF' },
    { id: 'lucide:FileSpreadsheet', label: 'Data / Nilai' },
    { id: 'lucide:Presentation', label: 'Slide Presentasi' },
    { id: 'lucide:Brain', label: 'Logika & Kognitif' },
    { id: 'lucide:Lightbulb', label: 'Ide & Konsep' },
    { id: 'lucide:PenTool', label: 'Karya Tulis' }
  ],
  'Mata Pelajaran': [
    { id: 'lucide:Calculator', label: 'Matematika' },
    { id: 'lucide:FlaskConical', label: 'Kimia / Sains' },
    { id: 'lucide:Microscope', label: 'Biologi / Lab' },
    { id: 'lucide:Cpu', label: 'Informatika & AI' },
    { id: 'lucide:Code2', label: 'Pemrograman' },
    { id: 'lucide:Terminal', label: 'Teknologi' },
    { id: 'lucide:Globe', label: 'Geografi / Global' },
    { id: 'lucide:Map', label: 'Sejarah & Peta' },
    { id: 'lucide:Landmark', label: 'PPKn / Tata Negara' },
    { id: 'lucide:Scale', label: 'Hukum & Ekonomi' },
    { id: 'lucide:Languages', label: 'Bahasa' },
    { id: 'lucide:Palette', label: 'Seni Rupa' },
    { id: 'lucide:Music', label: 'Seni Musik' },
    { id: 'lucide:Activity', label: 'PJOK / Kesehatan' },
    { id: 'lucide:Leaf', label: 'Lingkungan' },
    { id: 'lucide:BarChart3', label: 'Statistika & Bisnis' }
  ],
  'Tautan, Rumah & Media': [
    { id: 'lucide:Home', label: 'Rumah Utama' },
    { id: 'lucide:FolderKanban', label: 'Folder Rumah' },
    { id: 'lucide:FolderOpen', label: 'Direktori Materi' },
    { id: 'lucide:Link2', label: 'Tautan Eksternal' },
    { id: 'lucide:FileCode2', label: 'Modul HTML' },
    { id: 'lucide:PlayCircle', label: 'Video Belajar' },
    { id: 'lucide:Film', label: 'Media Visual' },
    { id: 'lucide:Headphones', label: 'Audio / Podcast' },
    { id: 'lucide:Monitor', label: 'Simulasi Layar' },
    { id: 'lucide:Image', label: 'Galeri Gambar' },
    { id: 'lucide:Cloud', label: 'Google Drive' },
    { id: 'lucide:Download', label: 'Unduhan' },
    { id: 'lucide:Puzzle', label: 'Kuis Interaktif' },
    { id: 'lucide:MessageSquare', label: 'Diskusi / Forum' }
  ],
  'Status & Utilitas': [
    { id: 'lucide:CheckCircle2', label: 'Selesai' },
    { id: 'lucide:CheckSquare', label: 'Checklist' },
    { id: 'lucide:Zap', label: 'Akses Cepat' },
    { id: 'lucide:Sparkles', label: 'Unggulan' },
    { id: 'lucide:Star', label: 'Favorit' },
    { id: 'lucide:Calendar', label: 'Jadwal' },
    { id: 'lucide:Clock', label: 'Timeline' },
    { id: 'lucide:Bell', label: 'Pengumuman' },
    { id: 'lucide:Lock', label: 'Privat' },
    { id: 'lucide:KeyRound', label: 'Akses' },
    { id: 'lucide:Wrench', label: 'Alat Bantu' },
    { id: 'lucide:Database', label: 'Repositori' }
  ]
};

export function resolveIconMeta(iconValue) {
  const raw = String(iconValue || '').trim();
  if (raw.startsWith('lucide:')) {
    const key = raw.slice(7);
    if (ICON_COMPONENTS[key]) {
      return { type: 'lucide', key, Component: ICON_COMPONENTS[key] };
    }
  }
  if (ICON_COMPONENTS[raw]) {
    return { type: 'lucide', key: raw, Component: ICON_COMPONENTS[raw] };
  }
  if (raw && !raw.startsWith('lucide:')) {
    return { type: 'emoji', value: raw };
  }
  return { type: 'lucide', key: 'BookOpen', Component: BookOpen };
}
