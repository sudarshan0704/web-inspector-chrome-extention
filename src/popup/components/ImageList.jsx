import ImageCard from './ImageCard.jsx';

export default function ImageList({ images, totalCount }) {
  if (totalCount === 0) return <p className="state">No images found on this page.</p>;
  if (images.length === 0) return <p className="state">No images match the current filters.</p>;
  return (
    <ul className="list">
      {images.map((image) => (
        <ImageCard key={image.id} image={image} />
      ))}
    </ul>
  );
}
