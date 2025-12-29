import { ApolloProvider } from '@apollo/client';
import { client } from './graphql/client';
import { FlightMap } from './components/Map';
import { FilterProvider } from './context/FilterContext';
import './App.css';

function App() {
  return (
    <ApolloProvider client={client}>
      <FilterProvider>
        <FlightMap />
      </FilterProvider>
    </ApolloProvider>
  );
}

export default App;
