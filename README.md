# Inventory Tracker

A modern, full-stack inventory management application for tracking items across multiple storage locations. Built with React, Express, SQLite, and TypeScript.

## Features

- **Multi-location inventory tracking** - Organize items across different storage locations (walk-in cooler, dry storage, freezer, etc.)
- **Flexible item management** - Track vendor, brand, SKU, category, pricing, and weight information
- **Multiple pricing options** - Support for per-case, per-package, and per-pound pricing
- **Import/Export** - Bulk import and export inventory data via Excel/CSV
- **Dark mode** - Toggle between light and dark themes
- **Real-time updates** - React Query for efficient data synchronization
- **Professional UI** - Built with Radix UI components and Tailwind CSS

## Tech Stack

**Frontend:**
- React 18
- TypeScript
- Vite (build tool)
- Tailwind CSS (styling)
- React Query (data management)
- Radix UI (component library)
- React Hook Form (form handling)

**Backend:**
- Express.js
- SQLite with Drizzle ORM
- Node.js
- TypeScript

## Getting Started

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

1. Clone the repository:
```bash
git clone https://github.com/yourusername/inventory-tracker.git
cd inventory-tracker
```

2. Install dependencies:
```bash
npm install
```

3. Set up the database:
```bash
npm run db:push
```

### Development

Start the development server:
```bash
npm run dev
```

The application will be available at `http://localhost:5000` (or the configured port).

### Production Build

Build the application:
```bash
npm run build
```

Start the production server:
```bash
npm start
```

## Project Structure

```
├── client/              # React frontend
│   ├── src/
│   │   ├── components/  # React components
│   │   ├── pages/       # Page components
│   │   ├── hooks/       # Custom hooks
│   │   └── lib/         # Utilities
│   └── index.html
├── server/              # Express backend
│   ├── index.ts
│   ├── routes.ts
│   ├── storage.ts
│   └── static.ts
├── shared/              # Shared types and schemas
│   └── schema.ts        # Drizzle ORM schema
├── script/              # Build scripts
└── vite.config.ts       # Vite configuration
```

## Available Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build for production
- `npm start` - Run production build
- `npm run check` - Type-check with TypeScript
- `npm run db:push` - Sync database schema changes

## Usage

### Adding Items

1. Click the **Add Item** button to open the item form
2. Select a storage location
3. Fill in item details (name, vendor, SKU, pricing, etc.)
4. Click **Save**

### Managing Storage Locations

1. Click the **Add Location** button to create a new storage location
2. Enter the location name and save

### Import/Export

- **Export**: Use the Download button to export all inventory to Excel
- **Import**: Use the Upload button to import inventory from Excel (choose merge or replace mode)

### Theme Toggle

Use the sun/moon icon in the interface to toggle between light and dark modes.

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Support

For issues and questions, please open an issue on GitHub.
