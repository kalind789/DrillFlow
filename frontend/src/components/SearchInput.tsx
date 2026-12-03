import { Search } from 'lucide-react'

type Props = { value: string; onChange: (value: string) => void; placeholder: string }

// A search box with a magnifier inside it.
function SearchInput({ value, onChange, placeholder }: Props) {
  return (
    <div className="search-field">
      <Search />
      <input
        type="search"
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

export default SearchInput
