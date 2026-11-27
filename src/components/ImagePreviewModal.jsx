'use client';

import Image from 'next/image';
import { Modal } from '@/components/ui/Modal';

export function ImagePreviewModal({ image, onClose }) {
  return (
    <Modal
      isOpen={Boolean(image)}
      onClose={onClose}
      size="lg"
      title={image?.alt || 'Visualização de imagem'}
    >
      {image ? (
        <div className="relative h-[68vh] w-full overflow-hidden rounded-xl border border-line bg-canvas">
          <Image
            src={image.src}
            alt={image.alt || 'Imagem da placa'}
            fill
            className="object-contain p-2"
            unoptimized
          />
        </div>
      ) : null}
    </Modal>
  );
}
