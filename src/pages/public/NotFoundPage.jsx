import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { PublicLayout } from '../../layouts/PublicLayout';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';

export function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-3xl px-4 py-20">
        <EmptyState
          icon={Compass}
          title="Halaman Tidak Ditemukan"
          description="Tautan yang Anda tuju tidak tersedia atau telah dipindahkan."
          action={
            <Link to="/">
              <Button icon={ArrowLeft}>Kembali ke Beranda</Button>
            </Link>
          }
        />
      </div>
    </PublicLayout>
  );
}
