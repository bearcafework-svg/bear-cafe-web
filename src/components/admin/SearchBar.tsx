import { AdminSearch } from './ui/AdminSearch';

interface SearchBarProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  loading?: boolean;
  className?: string;
}

/**
 * Backwards-compatible wrapper forwarding to unified AdminSearch.
 */
export function SearchBar({
  value,
  onChange,
  placeholder = 'ค้นหา...',
  loading = false,
  className,
}: SearchBarProps) {
  return (
    <AdminSearch
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      loading={loading}
      className={className}
    />
  );
}
