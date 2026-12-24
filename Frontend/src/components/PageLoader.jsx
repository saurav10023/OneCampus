import { PageSpinner } from "./Ui";

const PageLoader = ({ message = "Opening page...", subtext = "Just a moment", compact = false }) => (
  <PageSpinner message={message} subtext={subtext} compact={compact} />
);

export default PageLoader;
